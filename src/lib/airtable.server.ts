// Sincronización de propiedades con la tabla "Managed Listings" de Airtable.
// - Airtable → web: registros nuevos se crean como propiedades de JCM con estado "to_edit";
//   los cambios en Airtable actualizan la propiedad.
// - Web → Airtable: propiedades nuevas se crean en Airtable; los cambios se envían.
// - Si el mismo registro cambió en los dos lados, gana el cambio más reciente.
// Detecta cambios comparando huellas (hash) de los campos sincronizados en cada lado.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { propertySlug } from "@/lib/property-form";

const BASE_ID = "appoqp6hS8evmneqd";
const TABLE_ID = "tblQ6TOOq8ZYaWQJU";
const API = `https://api.airtable.com/v0/${BASE_ID}/${TABLE_ID}`;

export const AT = {
  propertyId: "fldVSnHuqjnpGBXHR",
  title: "fld4BDrjWSucDXkpx",
  address: "fldXPjV2UDuGl5lEK",
  address2: "fldbdofkw2jAnzXIs",
  city: "fldAJjAajJngjFr9g",
  state: "fldjmM4XtXNYXjO2Z",
  zip: "fldLFivibifiJ4bHB",
  lat: "fld43MmJPZc7F215b",
  lng: "fldkuq6yYArWQTKFp",
  beds: "fldJwXcwlBxp5JWOE",
  baths: "fldIREyGO7lIKJfiZ",
  sqft: "fldtsklFF9NGqyK6X",
  rent: "fldPOIrcnvckD8RrE",
  deposit: "fldZbdWCakoz145FX",
  listingUrl: "fldYFV3wJ2fyQZXuM",
  applicationUrl: "fldZu1ey0dH7weHDi",
  videoUrl: "fldhBmvCjOxJDMKM1",
  status: "fld2bcvWlgz7EmlzX",
  dateCreated: "fldfHsFeRVZSYyO6x",
  dateUpdated: "fldDt8YmGwYP79Huu",
  lastModified: "fldpaOTkSbl2W6CEM",
} as const;

// Unidad por defecto cuando Airtable no trae Address2 (la web la exige).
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
  lat: number | null;
  lng: number | null;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  rent: number | null;
  deposit: number | null;
  video: string | null;
  status: "Active" | "Inactive" | null;
};

export type WebProperty = {
  id: string;
  company_id: string;
  address: string;
  unit_type: string;
  city: string | null;
  state: string | null;
  zip_code: string;
  latitude: number | null;
  longitude: number | null;
  bathrooms: string | null;
  square_feet: number | null;
  rent: number | null;
  deposit: number | null;
  virtual_tour_url: string | null;
  status: string;
  updated_at: string | null;
  category: { name: string } | null;
};
const WEB_COLUMNS =
  "id,company_id,address,unit_type,city,state,zip_code,latitude,longitude,bathrooms,square_feet,rent,deposit,virtual_tour_url,status,updated_at,category:property_categories(name)";

type Link = {
  record_id: string;
  property_id: string | null;
  airtable_status: string | null;
  airtable_hash: string | null;
  web_hash: string | null;
};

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
const zip5 = (v: string | null) => {
  const m = v?.match(/\d{5}/);
  return m ? m[0] : null;
};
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
function nowStamp() {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

// ---------- categorías (cuartos) ----------
export function bedsFromCategory(name: string | null | undefined) {
  if (!name) return null;
  if (/studio/i.test(name)) return 0;
  const m = name.match(/(\d+)/);
  return m ? Number(m[1]) : null;
}
function categoryForBeds(beds: number | null, categories: { id: string; name: string }[]) {
  if (beds == null) return null;
  const find = (re: RegExp) => categories.find((c) => re.test(c.name))?.id ?? null;
  if (beds <= 0) return find(/studio/i);
  if (beds >= 4) return find(/^\s*4\s*\+/) ?? find(/\b4\b/);
  return find(new RegExp(`^\\s*${beds}\\s+bedroom`, "i"));
}

// ---------- forma canónica de cada lado ----------
function canonFromAirtable(f: Fields): Canon {
  const status = text(f[AT.status]);
  return {
    address: text(f[AT.address]),
    unit: text(f[AT.address2]),
    city: text(f[AT.city]),
    state: text(f[AT.state]),
    zip: text(f[AT.zip]),
    lat: num(f[AT.lat], 6),
    lng: num(f[AT.lng], 6),
    beds: num(f[AT.beds], 0),
    baths: num(f[AT.baths], 1),
    sqft: num(f[AT.sqft], 0),
    rent: num(f[AT.rent]),
    deposit: num(f[AT.deposit]),
    video: text(f[AT.videoUrl]),
    status: status === "Active" ? "Active" : status === "Inactive" ? "Inactive" : null,
  };
}
function webStatus(status: string): Canon["status"] {
  if (status === "active") return "Active";
  if (status === "inactive" || status === "rented") return "Inactive";
  return null; // to_edit: no se envía el estado
}
function canonFromWeb(p: WebProperty): Canon {
  return {
    address: text(p.address),
    unit: p.unit_type === UNIT_PLACEHOLDER ? null : text(p.unit_type),
    city: text(p.city),
    state: text(p.state),
    zip: text(p.zip_code),
    lat: num(p.latitude, 6),
    lng: num(p.longitude, 6),
    beds: bedsFromCategory(p.category?.name),
    baths: num(p.bathrooms, 1),
    sqft: num(p.square_feet, 0),
    rent: num(p.rent),
    deposit: num(p.deposit),
    video: text(p.virtual_tour_url),
    status: webStatus(p.status),
  };
}

// Campos para escribir en Airtable desde una propiedad de la web.
function airtableFields(p: WebProperty, creating: boolean): Fields {
  const c = canonFromWeb(p);
  const fields: Fields = {
    [AT.address]: c.address,
    [AT.city]: c.city,
    [AT.state]: c.state,
    [AT.zip]: c.zip,
    [AT.lat]: c.lat,
    [AT.lng]: c.lng,
    [AT.baths]: c.baths == null ? null : Math.round(c.baths),
    [AT.sqft]: c.sqft,
    [AT.rent]: c.rent,
    [AT.deposit]: c.deposit,
    [AT.videoUrl]: c.video,
    [AT.dateUpdated]: nowStamp(),
  };
  if (c.unit) fields[AT.address2] = c.unit;
  if (c.beds != null) fields[AT.beds] = c.beds;
  if (c.status) fields[AT.status] = c.status;
  if (creating) {
    fields[AT.dateCreated] = new Date().toISOString().slice(0, 10);
    if (p.category?.name) fields[AT.title] = p.category.name;
    if (!c.status) fields[AT.status] = "Inactive";
  }
  return fields;
}

// Valores de la propiedad que vienen de Airtable (para crear o actualizar).
function webValuesFromAirtable(
  f: Fields,
  categories: { id: string; name: string }[],
  current?: WebProperty,
) {
  const c = canonFromAirtable(f);
  const values: Record<string, unknown> = {
    city: c.city,
    latitude: c.lat,
    longitude: c.lng,
    bathrooms: c.baths == null ? null : String(c.baths),
    square_feet: c.sqft,
    rent: c.rent,
    deposit: c.deposit,
    virtual_tour_url: httpUrl(c.video),
  };
  if (c.address || !current) values["address"] = c.address ?? "Address pending";
  if (c.unit || !current) values["unit_type"] = c.unit ?? UNIT_PLACEHOLDER;
  const state = c.state && c.state.length <= 50 ? c.state : null;
  if (state || !current) values["state"] = state ?? "MA";
  const zip = zip5(c.zip);
  if (zip || !current) values["zip_code"] = zip ?? "";
  const category = categoryForBeds(c.beds, categories);
  if (category) values["category_id"] = category;
  return values;
}

// Propiedad resultante (sin volver a leer la base) para calcular su huella.
function merged(
  base: Partial<WebProperty>,
  values: Record<string, unknown>,
  categories: { id: string; name: string }[],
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
    tt_property_id: num(rec.fields[AT.propertyId], 0),
    airtable_status: text(rec.fields[AT.status]),
    airtable_hash: airHash,
    web_hash: webHash,
    airtable_modified_at: text(rec.fields[AT.lastModified]),
    listing_url: text(rec.fields[AT.listingUrl]),
    application_url: text(rec.fields[AT.applicationUrl]),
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
    .select("record_id")
    .eq("property_id", propertyId)
    .maybeSingle();
  const webHash = await sha(canonFromWeb(prop));
  if (link.data) {
    const [rec] = await patchRecords([
      { id: link.data.record_id, fields: airtableFields(prop, false) },
    ]);
    if (rec)
      await saveLinks([linkRow(rec, prop.id, await sha(canonFromAirtable(rec.fields)), webHash)]);
  } else {
    const [rec] = await createRecords([airtableFields(prop, true)]);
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
        const previousStatus = link.airtable_status;
        const nowStatus = airCanon.status;
        if (nowStatus !== previousStatus) {
          if (nowStatus === "Active" && prop.status === "inactive") values["status"] = "active";
          if (nowStatus !== "Active" && prop.status === "active") values["status"] = "inactive";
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
          pushNow.map(({ rec, prop }) => ({ id: rec.id, fields: airtableFields(prop, false) })),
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
        const created = await createRecords(unlinked.map((p) => airtableFields(p, true)));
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
