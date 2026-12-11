// Sincronización de propiedades con la tabla "Available Aparments" de Airtable.
// - Airtable → web: registros nuevos se crean como propiedades de JCM con estado "to_edit";
//   los cambios en Airtable actualizan la propiedad.
// - Web → Airtable: propiedades nuevas se crean en Airtable; los cambios se envían.
// - Si el mismo registro cambió en los dos lados, gana el cambio más reciente.
// Detecta cambios comparando huellas (hash) de los campos sincronizados en cada lado.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { propertySlug } from "@/lib/property-form";

const BASE_ID = "appoqp6hS8evmneqd";
const TABLE_ID = "tblLXkbQtP4UngFdx";
const API = `https://api.airtable.com/v0/${BASE_ID}/${TABLE_ID}`;

export const AT = {
  address: "fldx9oH4rs6G6pGHR", // "16 Fifth Street, Chelsea, MA 02150"
  unit: "fld99BOIJJvBex2yj",
  landlord: "fldpcTKYwvFDFIo6r", // NAME (dueño / administrador)
  formulaCity: "fldRn3gwD8WmkHR3F",
  city: "fldJy5BIPH1TvQQh1",
  beds: "fld8OU26otWxpAGAX", // Room, Studio, 1..5, Commercial
  baths: "fldhwCQVLrCWn68wM",
  price: "fldif5LLeKwIMDGoW",
  deposit: "fldBTt4woxFXqPsRh",
  availability: "fldk5rNxq0mlN5f25", // AVAILABLE, SOON, ARCHIVED, RENTED
  availableDate: "fld2vWbLVPcn5yDSk",
  video: "fld4B6euCHuR8pYcn",
  description: "fldVXoXGi41hiOReV",
  englishText: "fldRgNnyIINvVXJB5",
  notes: "fldM6ODUrvSZ8QX2P",
  lastModified: "flduu7bdPyoymYyc4",
} as const;

// Unidad por defecto cuando Airtable no trae UNIT (la web la exige).
export const UNIT_PLACEHOLDER = "Entire unit";
// Límites por ejecución para no exceder el tiempo/peticiones del servidor; lo pendiente sigue en la próxima.
const MAX_WEB_UPDATES = 30;
const MAX_AIRTABLE_BATCHES = 15;

type Fields = Record<string, unknown>;
export type AirtableRecord = { id: string; createdTime: string; fields: Fields };

type Canon = {
  address: string | null;
  unit: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  beds: string | null;
  baths: number | null;
  rent: number | null;
  deposit: number | null;
  available: string | null;
  video: string | null;
  description: string | null;
  status: "active" | "inactive" | "rented" | null;
};

export type WebProperty = {
  id: string;
  company_id: string;
  address: string;
  unit_type: string;
  city: string | null;
  state: string | null;
  zip_code: string;
  bathrooms: string | null;
  rent: number | null;
  deposit: number | null;
  available_date: string | null;
  virtual_tour_url: string | null;
  description: string | null;
  status: string;
  updated_at: string | null;
  category: { name: string } | null;
};
const WEB_COLUMNS =
  "id,company_id,address,unit_type,city,state,zip_code,bathrooms,rent,deposit,available_date,virtual_tour_url,description,status,updated_at,category:property_categories(name)";

type Link = {
  record_id: string;
  property_id: string | null;
  airtable_status: string | null;
  airtable_hash: string | null;
  web_hash: string | null;
};
type Category = { id: string; name: string };

// ---------- utilidades ----------
function token() {
  const value = process.env["AIRTABLE_TOKEN"];
  if (!value) throw new Error("AIRTABLE_TOKEN is not configured in Lovable Cloud → Secrets.");
  return value;
}
async function airtable(path: string, init?: RequestInit) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(`${API}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token()}`,
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
    if (response.status === 429) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      continue;
    }
    const body = (await response.json().catch(() => ({}))) as {
      error?: { message?: string } | string;
    } & Record<string, unknown>;
    if (!response.ok) {
      const message =
        typeof body.error === "string" ? body.error : (body.error?.message ?? response.statusText);
      throw new Error(`Airtable ${response.status}: ${message}`);
    }
    return body;
  }
  throw new Error("Airtable is rate limiting the requests. It will retry on the next sync.");
}
const text = (v: unknown) => {
  if (v == null) return null;
  const s = (
    typeof v === "object" && v && "name" in v ? String((v as { name: unknown }).name) : String(v)
  ).trim();
  return s ? s : null;
};
const num = (v: unknown, decimals = 2) => {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number.parseFloat(String(v));
  if (!Number.isFinite(n)) return null;
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
};
const httpUrl = (v: string | null) => (v && /^https?:\/\/\S+$/i.test(v) ? v : null);
const isoDate = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
async function sha(canon: Canon) {
  const bytes = new TextEncoder().encode(JSON.stringify(canon));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function chunks<T>(items: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

// ---------- dirección ----------
// "16 Fifth Street, Chelsea, MA 02150" → calle, ciudad, estado, ZIP.
export function parseAddress(full: string | null) {
  const out = {
    street: null as string | null,
    city: null as string | null,
    state: null as string | null,
    zip: null as string | null,
  };
  if (!full) return out;
  const clean = full.replace(/\s+/g, " ").trim();
  out.zip = clean.match(/\b(\d{5})(?:-\d{4})?\b(?!.*\b\d{5}\b)/)?.[1] ?? null;
  const parts = clean
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  out.street = parts[0] ?? null;
  const tail = parts.slice(1).join(", ");
  const st = tail.match(/\b([A-Z]{2})\b(?:\s*\d{5}(?:-\d{4})?)?\s*$/);
  if (st) out.state = st[1] ?? null;
  if (parts.length >= 3) out.city = parts[1] ?? null;
  else if (parts.length === 2 && st) {
    const c = (parts[1] ?? "").slice(0, st.index).trim();
    out.city = c || null;
  }
  return out;
}
function fullAddress(
  street: string | null,
  city: string | null,
  state: string | null,
  zip: string | null,
) {
  const region = [state, zip].filter(Boolean).join(" ");
  return [street, city, region].filter(Boolean).join(", ") || null;
}

// ---------- categorías (cuartos) ----------
export function bedsLabelFromCategory(name: string | null | undefined) {
  if (!name) return null;
  if (/studio/i.test(name)) return "Studio";
  if (/room/i.test(name) && !/bed/i.test(name)) return "Room";
  const m = name.match(/(\d+)/);
  return m ? m[1]! : null;
}
function categoryForBeds(label: string | null, categories: Category[]) {
  if (!label) return null;
  const find = (re: RegExp) => categories.find((c) => re.test(c.name))?.id ?? null;
  if (/studio/i.test(label)) return find(/studio/i);
  if (/^room$/i.test(label))
    return categories.find((c) => /room/i.test(c.name) && !/bed/i.test(c.name))?.id ?? null;
  const n = Number(label);
  if (!Number.isFinite(n)) return null;
  if (n >= 4) return find(/^\s*4\s*\+/) ?? find(/\b4\b/);
  return find(new RegExp(`^\\s*${n}\\s+bedroom`, "i"));
}

// ---------- estados ----------
function statusFromAirtable(v: string | null): Canon["status"] {
  if (v === "AVAILABLE" || v === "SOON") return "active";
  if (v === "RENTED") return "rented";
  return "inactive"; // ARCHIVED o sin estado
}
function webStatusCanon(status: string): Canon["status"] {
  return status === "active" || status === "inactive" || status === "rented" ? status : null; // to_edit: no se envía
}
function airtableAvailability(web: Canon["status"], current: string | null) {
  if (web === "active") return current === "SOON" ? "SOON" : "AVAILABLE";
  if (web === "rented") return "RENTED";
  if (web === "inactive") return "ARCHIVED";
  return null;
}

// ---------- forma canónica de cada lado ----------
function canonFromAirtable(f: Fields): Canon {
  const a = parseAddress(text(f[AT.address]));
  return {
    address: a.street,
    unit: text(f[AT.unit]),
    city: text(f[AT.city]) ?? text(f[AT.formulaCity]) ?? a.city,
    state: a.state,
    zip: a.zip,
    beds: text(f[AT.beds]),
    baths: num(f[AT.baths], 1),
    rent: num(f[AT.price]),
    deposit: num(f[AT.deposit]),
    available: isoDate(text(f[AT.availableDate])),
    video: httpUrl(text(f[AT.video])),
    description: text(f[AT.description]) ?? text(f[AT.englishText]),
    status: statusFromAirtable(text(f[AT.availability])),
  };
}
function canonFromWeb(p: WebProperty): Canon {
  return {
    address: text(p.address),
    unit: p.unit_type === UNIT_PLACEHOLDER ? null : text(p.unit_type),
    city: text(p.city),
    state: text(p.state),
    zip: text(p.zip_code),
    beds: bedsLabelFromCategory(p.category?.name),
    baths: num(p.bathrooms, 1),
    rent: num(p.rent),
    deposit: num(p.deposit),
    available: isoDate(text(p.available_date)),
    video: text(p.virtual_tour_url),
    description: text(p.description),
    status: webStatusCanon(p.status),
  };
}

// Campos para escribir en Airtable desde una propiedad de la web.
// "current" es lo que hay hoy en Airtable (para no cambiar SOON por AVAILABLE ni "5" por "4").
function airtableFields(
  p: WebProperty,
  categories: Category[],
  current: { availability: string | null; beds: string | null } | null,
): Fields {
  const c = canonFromWeb(p);
  const fields: Fields = {
    [AT.address]: fullAddress(c.address, c.city, c.state, c.zip),
    [AT.city]: c.city,
    [AT.baths]: c.baths,
    [AT.price]: c.rent,
    [AT.deposit]: c.deposit,
    [AT.availableDate]: c.available,
    [AT.video]: c.video,
    [AT.description]: c.description,
  };
  if (c.unit) fields[AT.unit] = c.unit;
  const sameCategory =
    current?.beds != null &&
    categoryForBeds(current.beds, categories) === categoryForBeds(c.beds, categories);
  if (c.beds && !sameCategory) fields[AT.beds] = c.beds;
  const availability = airtableAvailability(c.status, current?.availability ?? null);
  if (availability) fields[AT.availability] = availability;
  else if (!current) fields[AT.availability] = "ARCHIVED";
  return fields;
}

// Valores de la propiedad que vienen de Airtable (para crear o actualizar).
function webValuesFromAirtable(f: Fields, categories: Category[], current?: WebProperty) {
  const c = canonFromAirtable(f);
  const values: Record<string, unknown> = {
    city: c.city,
    bathrooms: c.baths == null ? null : String(c.baths),
    rent: c.rent,
    deposit: c.deposit,
    available_date: c.available,
    virtual_tour_url: c.video,
  };
  if (c.description || !current) values["description"] = c.description ?? "";
  if (c.address || !current) values["address"] = c.address ?? "Address pending";
  if (c.unit || !current) values["unit_type"] = c.unit ?? UNIT_PLACEHOLDER;
  if (c.state || !current) values["state"] = c.state ?? "MA";
  if (c.zip || !current) values["zip_code"] = c.zip ?? "";
  const category = categoryForBeds(c.beds, categories);
  if (category) values["category_id"] = category;
  if (!current) {
    // Notas internas con el dueño y las notas de Airtable (solo al importar).
    const notes = [
      text(f[AT.landlord]) ? `Landlord (Airtable): ${text(f[AT.landlord])}` : null,
      text(f[AT.notes]),
    ]
      .filter(Boolean)
      .join("\n\n");
    if (notes) values["internal_restrictions"] = notes.slice(0, 10000);
  }
  return values;
}

// Propiedad resultante (sin volver a leer la base) para calcular su huella.
function merged(
  base: Partial<WebProperty>,
  values: Record<string, unknown>,
  categories: Category[],
): WebProperty {
  const categoryId = values["category_id"] as string | undefined;
  const category = categoryId
    ? (categories.find((c) => c.id === categoryId) ?? null)
    : (base.category ?? null);
  return {
    ...(base as WebProperty),
    ...(values as Partial<WebProperty>),
    category: category ? { name: category.name } : null,
  };
}

// ---------- lectura ----------
export async function fetchAirtableRecords() {
  const records: AirtableRecord[] = [];
  let offset: string | undefined;
  const fieldParams = Object.values(AT)
    .map((id) => `fields%5B%5D=${id}`)
    .join("&");
  do {
    const body = (await airtable(
      `?pageSize=100&returnFieldsByFieldId=true&${fieldParams}${offset ? `&offset=${encodeURIComponent(offset)}` : ""}`,
    )) as { records: AirtableRecord[]; offset?: string };
    records.push(...body.records);
    offset = body.offset;
  } while (offset);
  return records;
}
async function readWebProperties(ids?: string[]) {
  const rows: WebProperty[] = [];
  if (ids) {
    for (const part of chunks(ids, 150)) {
      const r = await supabaseAdmin.from("properties").select(WEB_COLUMNS).in("id", part);
      if (r.error) throw new Error(`Couldn't read properties: ${r.error.message}`);
      rows.push(...(r.data as unknown as WebProperty[]));
    }
    return rows;
  }
  for (let from = 0; ; from += 1000) {
    const r = await supabaseAdmin
      .from("properties")
      .select(WEB_COLUMNS)
      .order("id")
      .range(from, from + 999);
    if (r.error) throw new Error(`Couldn't read properties: ${r.error.message}`);
    rows.push(...(r.data as unknown as WebProperty[]));
    if (r.data.length < 1000) break;
  }
  return rows;
}
async function readLinks() {
  const rows: Link[] = [];
  for (let from = 0; ; from += 1000) {
    const r = await supabaseAdmin
      .from("airtable_property_links")
      .select("record_id,property_id,airtable_status,airtable_hash,web_hash")
      .order("record_id")
      .range(from, from + 999);
    if (r.error) throw new Error(`Couldn't read Airtable links: ${r.error.message}`);
    rows.push(...r.data);
    if (r.data.length < 1000) break;
  }
  return rows;
}
async function jcmCategories() {
  const operator = await supabaseAdmin.rpc("operator_company");
  const companyId = (operator.data as string | null) ?? null;
  if (!companyId) throw new Error("There is no operator company (JCM Realty Group).");
  const cats = await supabaseAdmin
    .from("property_categories")
    .select("id,name")
    .eq("company_id", companyId);
  return { companyId, categories: cats.data ?? [] };
}
function linkRow(
  rec: AirtableRecord,
  propertyId: string | null,
  airHash: string,
  webHash: string | null,
) {
  return {
    record_id: rec.id,
    property_id: propertyId,
    tt_property_id: null,
    airtable_status: text(rec.fields[AT.availability]),
    airtable_hash: airHash,
    web_hash: webHash,
    airtable_modified_at: text(rec.fields[AT.lastModified]),
    listing_url: null,
    application_url: null,
    synced_at: new Date().toISOString(),
  };
}
async function saveLinks(rows: ReturnType<typeof linkRow>[]) {
  for (const part of chunks(rows, 200)) {
    const r = await supabaseAdmin
      .from("airtable_property_links")
      .upsert(part, { onConflict: "record_id" });
    if (r.error) throw new Error(`Couldn't save Airtable links: ${r.error.message}`);
  }
}

// ---------- escritura en Airtable ----------
async function patchRecords(items: { id: string; fields: Fields }[]) {
  const out: AirtableRecord[] = [];
  for (const part of chunks(items, 10)) {
    const body = (await airtable("", {
      method: "PATCH",
      body: JSON.stringify({ records: part, typecast: true, returnFieldsByFieldId: true }),
    })) as { records: AirtableRecord[] };
    out.push(...body.records);
  }
  return out;
}
async function createRecords(items: Fields[]) {
  const out: AirtableRecord[] = [];
  for (const part of chunks(items, 10)) {
    const body = (await airtable("", {
      method: "POST",
      body: JSON.stringify({
        records: part.map((fields) => ({ fields })),
        typecast: true,
        returnFieldsByFieldId: true,
      }),
    })) as { records: AirtableRecord[] };
    out.push(...body.records);
  }
  return out;
}

// Envía una propiedad de la web a Airtable (al guardarla en el formulario).
export async function pushPropertyToAirtable(propertyId: string) {
  const [prop] = await readWebProperties([propertyId]);
  if (!prop) return;
  const link = await supabaseAdmin
    .from("airtable_property_links")
    .select("record_id,airtable_status")
    .eq("property_id", propertyId)
    .maybeSingle();
  const { categories } = await jcmCategories();
  const webHash = await sha(canonFromWeb(prop));
  if (link.data) {
    const current = { availability: link.data.airtable_status, beds: null };
    const [rec] = await patchRecords([
      { id: link.data.record_id, fields: airtableFields(prop, categories, current) },
    ]);
    if (rec)
      await saveLinks([linkRow(rec, prop.id, await sha(canonFromAirtable(rec.fields)), webHash)]);
  } else {
    const [rec] = await createRecords([airtableFields(prop, categories, null)]);
    if (rec)
      await saveLinks([linkRow(rec, prop.id, await sha(canonFromAirtable(rec.fields)), webHash)]);
  }
}

// ---------- sincronización completa ----------
export type SyncResult = {
  skipped?: boolean;
  imported: number;
  updatedWeb: number;
  updatedAirtable: number;
  createdAirtable: number;
  pending: number;
  errors: string[];
};

export async function runAirtableSync(trigger: "schedule" | "manual"): Promise<SyncResult> {
  const result: SyncResult = {
    imported: 0,
    updatedWeb: 0,
    updatedAirtable: 0,
    createdAirtable: 0,
    pending: 0,
    errors: [],
  };
  const lock = await supabaseAdmin.rpc("airtable_sync_begin");
  if (lock.error) throw new Error(`Airtable sync isn't set up: ${lock.error.message}`);
  if (lock.data !== true) return { ...result, skipped: true };
  const run = await supabaseAdmin
    .from("airtable_sync_runs")
    .insert({ trigger })
    .select("id")
    .single();
  try {
    const [records, links, { companyId, categories }] = await Promise.all([
      fetchAirtableRecords(),
      readLinks(),
      jcmCategories(),
    ]);
    const linkByRecord = new Map(links.map((l) => [l.record_id, l]));
    const linkedIds = new Set(
      links.map((l) => l.property_id).filter((id): id is string => Boolean(id)),
    );
    const web = await readWebProperties();
    const webById = new Map(web.map((p) => [p.id, p]));
    const linkUpdates: ReturnType<typeof linkRow>[] = [];

    // 1) Registros nuevos en Airtable → propiedades "to_edit" de JCM
    const fresh = records.filter((r) => !linkByRecord.has(r.id));
    for (const part of chunks(fresh, 100)) {
      const rows = part.map((rec) => {
        const values = webValuesFromAirtable(rec.fields, categories);
        const base =
          propertySlug(`${String(values["address"])} ${String(values["unit_type"])}`) || "property";
        return {
          ...values,
          company_id: companyId,
          slug: `${base.slice(0, 300)}-${rec.id.slice(-6).toLowerCase()}`,
          description: "",
          status: "to_edit",
        };
      });
      const inserted = await supabaseAdmin
        .from("properties")
        .insert(rows as never)
        .select("id,slug");
      if (inserted.error) {
        result.errors.push(`Import failed: ${inserted.error.message}`);
        continue;
      }
      const bySlug = new Map(inserted.data.map((r) => [r.slug, r.id]));
      for (let i = 0; i < part.length; i++) {
        const rec = part[i]!;
        const row = rows[i]!;
        const id = bySlug.get(row.slug) ?? null;
        const prop = merged({ id: id ?? "", status: "to_edit", updated_at: null }, row, categories);
        linkUpdates.push(
          linkRow(rec, id, await sha(canonFromAirtable(rec.fields)), await sha(canonFromWeb(prop))),
        );
      }
      result.imported += inserted.data.length;
    }

    // 2) Registros ya vinculados: ver qué lado cambió
    const toPush: { rec: AirtableRecord; prop: WebProperty; webHash: string }[] = [];
    let webBudget = MAX_WEB_UPDATES;
    for (const rec of records) {
      const link = linkByRecord.get(rec.id);
      if (!link?.property_id) continue;
      const prop = webById.get(link.property_id);
      if (!prop) continue;
      const airCanon = canonFromAirtable(rec.fields);
      const airHash = await sha(airCanon);
      const webHash = await sha(canonFromWeb(prop));
      const airChanged = airHash !== link.airtable_hash;
      const webChanged = webHash !== link.web_hash;
      if (!airChanged && !webChanged) continue;

      let airtableWins = airChanged && !webChanged;
      if (airChanged && webChanged) {
        const airAt = Date.parse(text(rec.fields[AT.lastModified]) ?? rec.createdTime);
        const webAt = Date.parse(prop.updated_at ?? "");
        airtableWins = Number.isFinite(airAt) && (!Number.isFinite(webAt) || airAt > webAt);
      }

      if (airtableWins) {
        if (webBudget <= 0) {
          result.pending += 1;
          continue;
        }
        webBudget -= 1;
        const values = webValuesFromAirtable(rec.fields, categories, prop);
        // Estado: se copia cuando cambia en Airtable ("To edit" y "Rented" no se tocan).
        // Estado: se copia cuando cambia en Airtable. "To edit" no se toca, y una propiedad
        // rentada por un cliente de la web solo se libera desde la web (deshacer renta).
        const previousStatus = statusFromAirtable(link.airtable_status);
        const nowStatus = airCanon.status;
        if (
          nowStatus &&
          nowStatus !== previousStatus &&
          prop.status !== "to_edit" &&
          nowStatus !== prop.status
        ) {
          let clientRental = false;
          if (prop.status === "rented") {
            const rental = await supabaseAdmin
              .from("client_pipeline")
              .select("client_id")
              .eq("rented_property_id", prop.id)
              .eq("status", "rented")
              .limit(1);
            clientRental = Boolean(rental.data?.length);
          }
          if (!clientRental) values["status"] = nowStatus;
        }
        values["updated_at"] = new Date().toISOString();
        const updated = await supabaseAdmin
          .from("properties")
          .update(values as never)
          .eq("id", prop.id);
        if (updated.error) {
          result.errors.push(`Update ${prop.address}: ${updated.error.message}`);
          continue;
        }
        linkUpdates.push(
          linkRow(rec, prop.id, airHash, await sha(canonFromWeb(merged(prop, values, categories)))),
        );
        result.updatedWeb += 1;
      } else {
        toPush.push({ rec, prop, webHash });
      }
    }

    // 3) Cambios de la web → Airtable
    let batches = MAX_AIRTABLE_BATCHES;
    const pushNow = toPush.slice(0, batches * 10);
    result.pending += toPush.length - pushNow.length;
    if (pushNow.length) {
      try {
        const patched = await patchRecords(
          pushNow.map(({ rec, prop }) => ({
            id: rec.id,
            fields: airtableFields(prop, categories, {
              availability: text(rec.fields[AT.availability]),
              beds: text(rec.fields[AT.beds]),
            }),
          })),
        );
        batches -= Math.ceil(pushNow.length / 10);
        const byId = new Map(patched.map((r) => [r.id, r]));
        for (const { rec, prop, webHash } of pushNow) {
          const after = byId.get(rec.id) ?? rec;
          linkUpdates.push(
            linkRow(after, prop.id, await sha(canonFromAirtable(after.fields)), webHash),
          );
        }
        result.updatedAirtable += patched.length;
      } catch (e) {
        result.errors.push(e instanceof Error ? e.message : String(e));
      }
    }

    // 4) Propiedades de la web sin registro en Airtable → crear registro
    const unlinkedAll = web.filter((p) => !linkedIds.has(p.id));
    const unlinked = unlinkedAll.slice(0, Math.max(0, batches) * 10);
    result.pending += unlinkedAll.length - unlinked.length;
    if (unlinked.length) {
      try {
        const created = await createRecords(
          unlinked.map((p) => airtableFields(p, categories, null)),
        );
        for (let i = 0; i < created.length; i++) {
          const rec = created[i]!;
          const prop = unlinked[i]!;
          linkUpdates.push(
            linkRow(
              rec,
              prop.id,
              await sha(canonFromAirtable(rec.fields)),
              await sha(canonFromWeb(prop)),
            ),
          );
        }
        result.createdAirtable += created.length;
      } catch (e) {
        result.errors.push(e instanceof Error ? e.message : String(e));
      }
    }

    await saveLinks(linkUpdates);
  } catch (e) {
    result.errors.push(e instanceof Error ? e.message : String(e));
  } finally {
    if (run.data)
      await supabaseAdmin
        .from("airtable_sync_runs")
        .update({
          finished_at: new Date().toISOString(),
          ok: result.errors.length === 0,
          imported: result.imported,
          updated_web: result.updatedWeb,
          updated_airtable: result.updatedAirtable,
          created_airtable: result.createdAirtable,
          pending: result.pending,
          errors: result.errors.slice(0, 20),
        })
        .eq("id", run.data.id);
    await supabaseAdmin.rpc("airtable_sync_end");
  }
  return result;
}
