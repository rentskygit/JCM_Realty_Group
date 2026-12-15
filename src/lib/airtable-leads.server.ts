// Sincronización de clientes con la tabla "Leads" de Airtable.
// - Leads de Airtable → cuentas de cliente en la web (contraseña por defecto, pendientes de activar).
//   Sin email, se entra con el teléfono (la cuenta usa un email interno).
// - Clientes que se registran en la web → lead nuevo (No Contacted · Website).
// - Cambios de datos del cliente (nombre, teléfono, email) en la web → Airtable, y al revés.
// - Lead Stage de Airtable → estado del cliente en la web (cuando cambia en Airtable).
// Solo usuarios con rol "client" (y ningún otro rol) se sincronizan.
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const BASE_ID = "appoqp6hS8evmneqd";
const TABLE_ID = "tblMvbn5VG2aMRRmX";
const API = `https://api.airtable.com/v0/${BASE_ID}/${TABLE_ID}`;

export const LEAD = {
  first: "fldCAkW6rUgXI3G0Z",
  last: "fldfooxdLInFp6Opz",
  phone: "fldB6aZ3dYPYVcEky",
  email: "fldTgeOET45dbfBOb",
  stage: "fldkIK1DrnuWJYADq",
  dateCreated: "fldgPIMpA7oKP3y99",
  origin: "fldMqsT40ybvISSjd",
  webAccount: "fldbJX5GsjVqTOAOZ",
  lastModified: "fldO1Fd8bvPdwJQDy",
} as const;

export const DEFAULT_LEAD_PASSWORD = "looking_home";
export const PHONE_EMAIL_DOMAIN = "phone.jcmrealtygroup.com";
// Cuentas nuevas por ejecución (cada 5 minutos); el resto sigue en la próxima.
const MAX_NEW_USERS = 60;
// Cuentas sin vínculo que se reparan por ejecución
const MAX_REPAIR = 300;
const MAX_IMPORT_PAGES = 3;
const MAX_CHANGE_PAGES = 5;
const MAX_PUSH_BATCHES = 15;
// Revisión completa nocturna: leads vinculados revisados por ejecución
const FULL_CHUNK = 500;
const FULL_FETCH = 80;

type Fields = Record<string, unknown>;
type LeadRecord = { id: string; createdTime: string; fields: Fields };
type Profile = { id: string; name: string | null; email: string | null; phone: string | null };
type Link = {
  user_id: string;
  record_id: string;
  record_created_at: string | null;
  lead_stage: string | null;
  airtable_hash: string | null;
  web_hash: string | null;
};
type Account = {
  user_id: string;
  source: string | null;
  pending: boolean;
  placeholder_email: boolean;
  login_phone: string | null;
};
type Canon = {
  first: string | null;
  last: string | null;
  phone: string | null;
  email: string | null;
};

// Lead Stage → estado del cliente en la web
export function pipelineFromStage(stage: string | null) {
  switch (stage) {
    case "Pre-Qualified":
      return "qualified";
    case "Showing":
      return "showing";
    case "Application":
      return "application";
    case "Rented":
      return "rented";
    case "Disqualified":
      return "disqualified";
    case "Closed":
    case "No Longer Interested":
      return "rejected";
    default:
      return "new";
  }
}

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
export function normalizeEmail(v: unknown) {
  const s = text(v)?.toLowerCase() ?? null;
  return s && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s) ? s : null;
}
export function normalizePhone(v: unknown) {
  const s = text(v);
  if (!s) return null;
  const parsed = parsePhoneNumberFromString(s, "US");
  return parsed && parsed.isValid() ? parsed.number : null;
}
function airtablePhone(e164: string | null) {
  if (!e164) return null;
  const parsed = parsePhoneNumberFromString(e164);
  if (!parsed) return e164;
  return parsed.countryCallingCode === "1" ? parsed.formatNational() : parsed.formatInternational();
}
export function phoneEmail(e164: string) {
  return `lead.${e164.replace(/\D/g, "")}@${PHONE_EMAIL_DOMAIN}`;
}
export function isPhoneEmail(email: string | null | undefined) {
  return Boolean(email?.toLowerCase().endsWith(`@${PHONE_EMAIL_DOMAIN}`));
}
function splitName(name: string | null) {
  const clean = (name ?? "").replace(/\s+/g, " ").trim();
  if (!clean || clean.includes("@")) return { first: null, last: null };
  const [first, ...rest] = clean.split(" ");
  return { first: first || null, last: rest.join(" ") || null };
}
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
async function pages<T>(
  read: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const r = await read(from, from + 999);
    if (r.error) throw new Error(r.error.message);
    rows.push(...(r.data ?? []));
    if ((r.data ?? []).length < 1000) break;
  }
  return rows;
}

function canonFromLead(f: Fields): Canon {
  return {
    first: text(f[LEAD.first]),
    last: text(f[LEAD.last]),
    phone: normalizePhone(f[LEAD.phone]),
    email: normalizeEmail(f[LEAD.email]),
  };
}
function canonFromProfile(p: Profile): Canon {
  const { first, last } = splitName(p.name);
  return {
    first,
    last,
    phone: normalizePhone(p.phone),
    email: isPhoneEmail(p.email) ? null : normalizeEmail(p.email),
  };
}
function leadFields(p: Profile): Fields {
  const c = canonFromProfile(p);
  const fields: Fields = {
    [LEAD.first]: c.first,
    [LEAD.last]: c.last,
    [LEAD.phone]: airtablePhone(c.phone),
  };
  if (c.email) fields[LEAD.email] = c.email;
  return fields;
}

// ---------- Airtable ----------
async function listLeads(formula: string, maxPages: number) {
  const records: LeadRecord[] = [];
  let offset: string | undefined;
  const fieldParams = Object.values(LEAD)
    .map((id) => `fields%5B%5D=${id}`)
    .join("&");
  for (let page = 0; page < maxPages; page++) {
    const body = (await airtable(
      `?pageSize=100&returnFieldsByFieldId=true&${fieldParams}&filterByFormula=${encodeURIComponent(formula)}${offset ? `&offset=${encodeURIComponent(offset)}` : ""}`,
    )) as { records: LeadRecord[]; offset?: string };
    records.push(...body.records);
    offset = body.offset;
    if (!offset) return { records, more: false };
  }
  return { records, more: true };
}
async function patchLeads(items: { id: string; fields: Fields }[]) {
  const out: LeadRecord[] = [];
  for (const part of chunks(items, 10)) {
    const body = (await airtable("", {
      method: "PATCH",
      body: JSON.stringify({ records: part, typecast: true, returnFieldsByFieldId: true }),
    })) as { records: LeadRecord[] };
    out.push(...body.records);
  }
  return out;
}
async function createLeads(items: Fields[]) {
  const out: LeadRecord[] = [];
  for (const part of chunks(items, 10)) {
    const body = (await airtable("", {
      method: "POST",
      body: JSON.stringify({
        records: part.map((fields) => ({ fields })),
        typecast: true,
        returnFieldsByFieldId: true,
      }),
    })) as { records: LeadRecord[] };
    out.push(...body.records);
  }
  return out;
}

// ---------- web ----------
async function operatorCompany() {
  const r = await supabaseAdmin.rpc("operator_company");
  const id = (r.data as string | null) ?? null;
  if (!id) throw new Error("There is no operator company (JCM Realty Group).");
  return id;
}
async function setPipeline(companyId: string, userId: string, status: string) {
  if (status === "new") return;
  await supabaseAdmin.from("client_pipeline").upsert(
    {
      company_id: companyId,
      client_id: userId,
      status,
      rented_property_id: null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "company_id,client_id" },
  );
  await supabaseAdmin.from("client_status_events").insert({
    company_id: companyId,
    client_id: userId,
    status,
    property_id: null,
    changed_by: null,
  });
}
function linkRow(userId: string, rec: LeadRecord, airHash: string, webHash: string | null) {
  return {
    user_id: userId,
    record_id: rec.id,
    record_created_at: rec.createdTime,
    lead_stage: text(rec.fields[LEAD.stage]),
    airtable_hash: airHash,
    web_hash: webHash,
    synced_at: new Date().toISOString(),
  };
}
async function saveLinks(input: ReturnType<typeof linkRow>[]) {
  // Una cuenta (y un registro de Airtable) solo puede aparecer una vez por envío:
  // si hay varias filas, queda la última (la del lead más reciente).
  const byUser = new Map<string, ReturnType<typeof linkRow>>();
  for (const row of input) {
    for (const [user, other] of byUser)
      if (other.record_id === row.record_id && user !== row.user_id) byUser.delete(user);
    byUser.set(row.user_id, row);
  }
  const rows = [...byUser.values()];
  for (const part of chunks(rows, 200)) {
    const r = await supabaseAdmin
      .from("airtable_lead_links")
      .upsert(part, { onConflict: "user_id" });
    if (r.error) throw new Error(`Couldn't save lead links: ${r.error.message}`);
  }
}

// Envía a Airtable los datos de un cliente (al activar su cuenta o editar su perfil).
export async function pushLeadForUser(userId: string) {
  const roles = await supabaseAdmin.from("user_roles").select("role").eq("user_id", userId);
  if ((roles.data ?? []).some((r) => r.role !== "client")) return;
  const profile = await supabaseAdmin
    .from("profiles")
    .select("id,name,email,phone")
    .eq("id", userId)
    .maybeSingle();
  if (!profile.data) return;
  const link = await supabaseAdmin
    .from("airtable_lead_links")
    .select("record_id")
    .eq("user_id", userId)
    .maybeSingle();
  const webHash = await sha(canonFromProfile(profile.data));
  if (link.data) {
    const [rec] = await patchLeads([{ id: link.data.record_id, fields: leadFields(profile.data) }]);
    if (rec) await saveLinks([linkRow(userId, rec, await sha(canonFromLead(rec.fields)), webHash)]);
  } else {
    const [rec] = await createLeads([newLeadFields(profile.data)]);
    if (rec) await saveLinks([linkRow(userId, rec, await sha(canonFromLead(rec.fields)), webHash)]);
  }
}
function newLeadFields(p: Profile): Fields {
  return {
    ...leadFields(p),
    [LEAD.dateCreated]: new Date().toISOString().slice(0, 10),
    [LEAD.stage]: "No Contacted",
    [LEAD.origin]: "Website",
    [LEAD.webAccount]: p.id,
  };
}

export type LeadsSyncResult = {
  skipped?: boolean;
  repairedLinks: number;
  createdUsers: number;
  linkedUsers: number;
  updatedWeb: number;
  updatedAirtable: number;
  createdLeads: number;
  importPending: boolean;
  /** Revisión completa en curso: revisados en esta ejecución y los que faltan */
  fullCheck?: { checked: number; remaining: number };
  errors: string[];
};

export async function runLeadsSync(
  opts: { maxNewUsers?: number; timeBudgetMs?: number } = {},
): Promise<LeadsSyncResult> {
  // Modo "ponerse al día": más cuentas por ejecución, sin pasar del tiempo disponible.
  const maxNewUsers = Math.min(opts.maxNewUsers ?? MAX_NEW_USERS, 300);
  const timeBudgetMs = opts.timeBudgetMs ?? 90_000;
  const result: LeadsSyncResult = {
    repairedLinks: 0,
    createdUsers: 0,
    linkedUsers: 0,
    updatedWeb: 0,
    updatedAirtable: 0,
    createdLeads: 0,
    importPending: false,
    errors: [],
  };
  const lock = await supabaseAdmin.rpc("airtable_leads_begin");
  if (lock.error) throw new Error(`Leads sync isn't set up: ${lock.error.message}`);
  if (lock.data !== true) return { ...result, skipped: true };
  const startedAt = new Date();
  const run = await supabaseAdmin
    .from("airtable_sync_runs")
    .insert({ trigger: "leads" })
    .select("id")
    .single();
  try {
    const companyId = await operatorCompany();
    const [roles, profiles, links, accounts, state] = await Promise.all([
      pages<{ user_id: string; role: string }>((a, b) =>
        supabaseAdmin.from("user_roles").select("user_id,role").order("user_id").range(a, b),
      ),
      pages<Profile>((a, b) =>
        supabaseAdmin.from("profiles").select("id,name,email,phone").order("id").range(a, b),
      ),
      pages<Link>((a, b) =>
        supabaseAdmin
          .from("airtable_lead_links")
          .select("user_id,record_id,record_created_at,lead_stage,airtable_hash,web_hash")
          .order("user_id")
          .range(a, b),
      ),
      pages<Account>((a, b) =>
        supabaseAdmin
          .from("client_accounts")
          .select("user_id,source,pending,placeholder_email,login_phone")
          .order("user_id")
          .range(a, b),
      ),
      supabaseAdmin.from("airtable_leads_state").select("*").eq("id", 1).maybeSingle(),
    ]);

    // Solo clientes "puros" (sin otro rol)
    const roleSets = new Map<string, Set<string>>();
    for (const r of roles)
      (roleSets.get(r.user_id) ?? roleSets.set(r.user_id, new Set()).get(r.user_id)!).add(r.role);
    const isClient = (id: string) => {
      const set = roleSets.get(id);
      return Boolean(set && set.size > 0 && [...set].every((r) => r === "client"));
    };
    const profileById = new Map(profiles.map((p) => [p.id, p]));
    const userByEmail = new Map<string, string>();
    for (const p of profiles) {
      const e = normalizeEmail(p.email);
      if (e) userByEmail.set(e, p.id);
    }
    const accountByUser = new Map(accounts.map((a) => [a.user_id, a]));
    const userByPhone = new Map<string, string>();
    for (const a of accounts) if (a.login_phone) userByPhone.set(a.login_phone, a.user_id);
    const linkByUser = new Map(links.map((l) => [l.user_id, l]));
    const linkUpdates: ReturnType<typeof linkRow>[] = [];
    const webAccountMarks: { id: string; fields: Fields }[] = [];

    // ---------- 0) Reparación: clientes sin vínculo cuyo lead ya está marcado en Airtable ----------
    // (una sincronización anterior marcó el lead en Airtable pero no alcanzó a guardar el vínculo)
    const orphans = profiles
      .filter((p) => isClient(p.id) && !linkByUser.has(p.id))
      .slice(0, MAX_REPAIR)
      .map((p) => p.id);
    // Solo a los clientes ya revisados aquí se les puede crear un lead nuevo (paso D)
    const checked = new Set(orphans);
    const repaired = new Set<string>();
    for (const part of chunks(orphans, 30)) {
      const formula = `OR(${part.map((id) => `{Web Account}='${id}'`).join(",")})`;
      const found = await listLeads(formula, 2);
      for (const rec of found.records) {
        const userId = text(rec.fields[LEAD.webAccount]);
        const profile = userId ? profileById.get(userId) : undefined;
        if (!userId || !profile) continue;
        const current = linkByUser.get(userId);
        if (current?.record_created_at && current.record_created_at >= rec.createdTime) continue;
        const row = linkRow(
          userId,
          rec,
          await sha(canonFromLead(rec.fields)),
          await sha(canonFromProfile(profile)),
        );
        linkByUser.set(userId, row);
        linkUpdates.push(row);
        repaired.add(userId);
      }
    }
    result.repairedLinks = repaired.size;
    await saveLinks(linkUpdates.splice(0));

    // ---------- A) Leads nuevos (sin "Web Account") → cuentas ----------
    const fresh = await listLeads(
      `{Web Account} = ''`,
      Math.max(MAX_IMPORT_PAGES, Math.ceil(maxNewUsers / 100) + 1),
    );
    let budget = maxNewUsers;
    for (const rec of fresh.records) {
      const c = canonFromLead(rec.fields);
      const stage = text(rec.fields[LEAD.stage]);
      const airHash = await sha(c);
      let userId: string | null =
        (c.email && userByEmail.get(c.email)) ||
        (c.phone && !c.email ? userByPhone.get(c.phone) : undefined) ||
        null;
      if (userId && !isClient(userId)) {
        webAccountMarks.push({
          id: rec.id,
          fields: { [LEAD.webAccount]: "Not linked: staff account" },
        });
        continue;
      }
      if (!userId) {
        if (!c.email && !c.phone) {
          webAccountMarks.push({
            id: rec.id,
            fields: { [LEAD.webAccount]: "Not created: no email or phone" },
          });
          continue;
        }
        if (budget <= 0 || Date.now() - startedAt.getTime() > timeBudgetMs) {
          result.importPending = true;
          continue;
        }
        budget -= 1;
        const name = [c.first, c.last].filter(Boolean).join(" ") || null;
        const email = c.email ?? phoneEmail(c.phone!);
        const created = await supabaseAdmin.auth.admin.createUser({
          email,
          password: DEFAULT_LEAD_PASSWORD,
          email_confirm: true,
          user_metadata: {
            name: name ?? undefined,
            phone: c.phone ?? undefined,
            source: "airtable",
          },
        });
        if (created.error || !created.data.user) {
          // Se marca en Airtable para no reintentar siempre el mismo registro.
          const reason = (created.error?.message ?? "user not created").slice(0, 120);
          webAccountMarks.push({ id: rec.id, fields: { [LEAD.webAccount]: `Error: ${reason}` } });
          result.errors.push(`Lead ${rec.id}: ${reason}`);
          continue;
        }
        userId = created.data.user.id;
        const loginPhone = c.phone && !userByPhone.has(c.phone) ? c.phone : null;
        const acc = await supabaseAdmin.from("client_accounts").upsert({
          user_id: userId,
          source: "airtable",
          pending: true,
          placeholder_email: !c.email,
          login_phone: loginPhone,
        });
        if (acc.error) result.errors.push(`Account ${rec.id}: ${acc.error.message}`);
        userByEmail.set(email, userId);
        if (loginPhone) userByPhone.set(loginPhone, userId);
        roleSets.set(userId, new Set(["client"]));
        const profile: Profile = { id: userId, name, email, phone: c.phone };
        profileById.set(userId, profile);
        await setPipeline(companyId, userId, pipelineFromStage(stage));
        const row = linkRow(userId, rec, airHash, await sha(canonFromProfile(profile)));
        linkByUser.set(userId, row);
        linkUpdates.push(row);
        result.createdUsers += 1;
      } else {
        // Ya existe: se vincula al lead más reciente con ese email/teléfono
        const current = linkByUser.get(userId);
        const newer =
          !current || !current.record_created_at || rec.createdTime > current.record_created_at;
        if (newer) {
          const profile = profileById.get(userId);
          const row = linkRow(
            userId,
            rec,
            airHash,
            profile ? await sha(canonFromProfile(profile)) : null,
          );
          if (!current) {
            const pipeline = await supabaseAdmin
              .from("client_pipeline")
              .select("status")
              .eq("company_id", companyId)
              .eq("client_id", userId)
              .maybeSingle();
            if (!pipeline.data) await setPipeline(companyId, userId, pipelineFromStage(stage));
          }
          linkByUser.set(userId, row);
          linkUpdates.push(row);
          result.linkedUsers += 1;
        }
      }
      webAccountMarks.push({ id: rec.id, fields: { [LEAD.webAccount]: userId } });
    }
    if (fresh.more) result.importPending = true;
    // Primero los vínculos y luego la marca en Airtable: si algo falla, el lead se reintenta
    // en vez de quedar marcado sin vínculo.
    await saveLinks(linkUpdates.splice(0));
    if (webAccountMarks.length) await patchLeads(webAccountMarks);

    // ---------- B) Cambios en Airtable → web ----------
    const linkByRecord = new Map([...linkByUser.values()].map((l) => [l.record_id, l]));
    const seen = new Set<string>();
    const applyLead = async (rec: LeadRecord) => {
      seen.add(rec.id);
      const link = linkByRecord.get(rec.id);
      if (!link) return;
      const profile = profileById.get(link.user_id);
      if (!profile || !isClient(link.user_id)) return;
      const c = canonFromLead(rec.fields);
      const airHash = await sha(c);
      const webHash = await sha(canonFromProfile(profile));
      const stage = text(rec.fields[LEAD.stage]);
      if (stage !== link.lead_stage)
        await setPipeline(companyId, link.user_id, pipelineFromStage(stage));
      const airChanged = airHash !== link.airtable_hash;
      const webChanged = webHash !== link.web_hash;
      let finalWebHash = webHash;
      if (airChanged && !webChanged) {
        const name = [c.first, c.last].filter(Boolean).join(" ") || profile.name;
        const values: Record<string, unknown> = { name, phone: c.phone ?? profile.phone };
        const account = accountByUser.get(link.user_id);
        // El email de la cuenta solo cambia desde Airtable si aún no la activó.
        if (
          account?.pending &&
          c.email &&
          c.email !== normalizeEmail(profile.email) &&
          !userByEmail.has(c.email)
        ) {
          const upd = await supabaseAdmin.auth.admin.updateUserById(link.user_id, {
            email: c.email,
            email_confirm: true,
          });
          if (!upd.error) {
            values["email"] = c.email;
            await supabaseAdmin
              .from("client_accounts")
              .update({ placeholder_email: false })
              .eq("user_id", link.user_id);
          }
        }
        const updated = await supabaseAdmin.from("profiles").update(values).eq("id", link.user_id);
        if (updated.error) {
          result.errors.push(`Profile ${link.user_id}: ${updated.error.message}`);
          return;
        }
        const next = { ...profile, ...(values as Partial<Profile>) };
        profileById.set(link.user_id, next);
        finalWebHash = await sha(canonFromProfile(next));
        result.updatedWeb += 1;
      }
      let row: ReturnType<typeof linkRow> | null = null;
      if (airChanged && !webChanged) row = linkRow(link.user_id, rec, airHash, finalWebHash);
      else if (stage !== link.lead_stage)
        row = linkRow(link.user_id, rec, link.airtable_hash ?? airHash, link.web_hash);
      if (row) {
        linkUpdates.push(row);
        linkByUser.set(link.user_id, row);
        linkByRecord.set(rec.id, row);
      }
    };
    let fullCursor = (state.data?.full_cursor ?? null) as string | null;
    const since = state.data?.modified_since ?? null;
    if (since) {
      const changed = await listLeads(
        `AND({Web Account} != '', IS_AFTER(LAST_MODIFIED_TIME(), '${new Date(since).toISOString()}'))`,
        MAX_CHANGE_PAGES,
      );
      for (const rec of changed.records) await applyLead(rec);
      // Demasiados cambios para una sola vez: el resto lo cubre la revisión completa.
      if (changed.more && fullCursor === null) fullCursor = "";
      await saveLinks(linkUpdates.splice(0));
    }

    // ---------- B2) Revisión completa (cada noche): todos los leads vinculados, por partes ----------
    if (fullCursor !== null) {
      const cursor = fullCursor;
      const ordered = [...linkByUser.values()]
        .filter((l) => l.user_id > cursor)
        .sort((a, b) => (a.user_id < b.user_id ? -1 : 1));
      const part = ordered.slice(0, FULL_CHUNK);
      for (const ids of chunks(
        part.map((l) => l.record_id).filter((id) => !seen.has(id)),
        FULL_FETCH,
      )) {
        const { records } = await listLeads(
          `OR(${ids.map((id) => `RECORD_ID()='${id}'`).join(",")})`,
          1,
        );
        for (const rec of records) await applyLead(rec);
      }
      await saveLinks(linkUpdates.splice(0));
      result.fullCheck = { checked: part.length, remaining: ordered.length - part.length };
      const done = part.length === ordered.length;
      fullCursor = done ? null : part[part.length - 1]!.user_id;
      await supabaseAdmin
        .from("airtable_leads_state")
        .update(
          done
            ? { full_cursor: null, full_done_at: new Date().toISOString() }
            : { full_cursor: fullCursor },
        )
        .eq("id", 1);
    }

    // ---------- C) Cambios de la web → Airtable ----------
    let batches = MAX_PUSH_BATCHES;
    const toPatch: { userId: string; recordId: string; profile: Profile }[] = [];
    for (const link of linkByUser.values()) {
      const profile = profileById.get(link.user_id);
      if (!profile || !isClient(link.user_id)) continue;
      const webHash = await sha(canonFromProfile(profile));
      if (webHash !== link.web_hash)
        toPatch.push({ userId: link.user_id, recordId: link.record_id, profile });
    }
    const patchNow = toPatch.slice(0, batches * 10);
    if (patchNow.length) {
      const patched = await patchLeads(
        patchNow.map((t) => ({ id: t.recordId, fields: leadFields(t.profile) })),
      );
      batches -= Math.ceil(patchNow.length / 10);
      const byId = new Map(patched.map((r) => [r.id, r]));
      for (const t of patchNow) {
        const rec = byId.get(t.recordId);
        if (rec)
          linkUpdates.push(
            linkRow(
              t.userId,
              rec,
              await sha(canonFromLead(rec.fields)),
              await sha(canonFromProfile(t.profile)),
            ),
          );
      }
      result.updatedAirtable += patched.length;
    }

    // Clientes de la web sin lead → lead nuevo (solo cuando ya se importaron todos los de Airtable,
    // para no duplicar a quien ya estaba en Airtable).
    if (!result.importPending) {
      const unlinked = profiles.filter(
        (p) =>
          isClient(p.id) &&
          !linkByUser.has(p.id) &&
          !accountByUser.get(p.id)?.pending &&
          // Ya se buscó en Airtable y no tiene lead (así no se duplica)
          checked.has(p.id),
      );
      const createNow = unlinked.slice(0, Math.max(0, batches) * 10);
      if (createNow.length) {
        const created = await createLeads(createNow.map(newLeadFields));
        for (let i = 0; i < created.length; i++) {
          const rec = created[i]!;
          const p = createNow[i]!;
          linkUpdates.push(
            linkRow(
              p.id,
              rec,
              await sha(canonFromLead(rec.fields)),
              await sha(canonFromProfile(p)),
            ),
          );
        }
        result.createdLeads += created.length;
      }
    }
    await saveLinks(linkUpdates.splice(0));

    // Próxima búsqueda de cambios: desde el inicio de esta ejecución (con margen)
    await supabaseAdmin
      .from("airtable_leads_state")
      .update({ modified_since: new Date(startedAt.getTime() - 2 * 60 * 1000).toISOString() })
      .eq("id", 1);
  } catch (e) {
    result.errors.push(e instanceof Error ? e.message : String(e));
  } finally {
    if (run.data)
      await supabaseAdmin
        .from("airtable_sync_runs")
        .update({
          finished_at: new Date().toISOString(),
          ok: result.errors.length === 0,
          imported: result.createdUsers,
          updated_web: result.updatedWeb,
          updated_airtable: result.updatedAirtable,
          created_airtable: result.createdLeads,
          pending: result.importPending ? 1 : 0,
          errors: result.errors.slice(0, 20),
        })
        .eq("id", run.data.id);
    await supabaseAdmin.rpc("airtable_leads_end");
  }
  return result;
}
