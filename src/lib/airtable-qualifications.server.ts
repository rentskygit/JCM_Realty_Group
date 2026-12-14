// Sincronización de qualifications con la tabla "Rental Qualifications Screening - INTAKE" de Airtable.
// - Registros de Airtable → qualifications en la web. Se vinculan al cliente con el mismo email
//   (o teléfono); si no hay cliente, quedan como walk-in de JCM.
// - Qualifications nuevas de la web → registro nuevo en Airtable.
// - Cambios en cualquiera de los dos lados se copian al otro; si cambió en los dos, gana el más reciente.
// - Solo se escriben en Airtable los campos que cambiaron, para no pisar textos de Airtable que la
//   web guarda de otra forma (por ejemplo la ciudad escrita a mano).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { normalizeEmail, normalizePhone } from "@/lib/airtable-leads.server";
import {
  activePath,
  hasVoucher,
  isFieldVisible,
  MA_CITIES,
  QUALIFICATION_PAGES,
  upgradeQualificationData,
  type QualData,
} from "@/lib/forms/qualification-schema";
import type { Json } from "@/integrations/supabase/types";
import { parsePhoneNumberFromString } from "libphonenumber-js";

const BASE_ID = "appoqp6hS8evmneqd";
const TABLE_ID = "tbl7u0qTFptkwjCDs";
const API = `https://api.airtable.com/v0/${BASE_ID}/${TABLE_ID}`;

// IDs de los campos de la tabla INTAKE
export const Q = {
  name: "fldUbiqszOcD9IKy1",
  last: "fldRf95TjhyAeBVQl",
  number: "fld7IrmQxxWChX7Kj",
  email: "fldPVffIi541pNWTw",
  createDate: "fldhsG95q7I1bIlkg",
  city: "fldJ8EqbMxkjAPtV6",
  bedrooms: "fld4V6W3Wyc42nThb",
  budget: "fldHUQGLZSFrh1Vw4",
  moveIn: "fldMXnzHFcj3YbVHD",
  moveReason: "fldojWCj8WLgHE6tx",
  parking: "fldHpcxpRdWUwQLJf",
  floor: "fldSJds0ivUzdq6iW",
  pets: "fldKOihf0iJsFG4JB",
  petOther: "fldy3l98G0hhOxz6s",
  people: "fldEiz5A5MQfI03pE",
  adults: "fld82Qm3yL63VUAcz",
  minors: "fldpJfrQ7cefmlXyR",
  minorsAges: "fldwIZxdmOSZPAYPh",
  allWork: "fldo3OhQ6UwUizxUf",
  peopleWork: "fldXNKHtOWFXn30wL",
  income: "fldJc8955lpe5GyKt",
  verify: "fldoPPcZvTgBsql9C",
  verifyOther: "fldc1kJfFAxsWWEQ7",
  credit: "fldWx4Pzvm2IpBJif",
  ssn: "fld9y2qlXToYDH7R7",
  refs: "fldCpr7joALXTyYlg",
  refsWhy: "fldDTcosPB3Y0XHN9",
  eviction: "fldWAjO3CO1gSGgFL",
  court: "fldXHBr75zlM7q4oZ",
  debts: "flduZtgBfXscSmMNx",
  felony: "fldURzzckp5DhIV3m",
  notes: "fldL03lEaVRREbrsf",
  govAssist: "fld9soW0lFmrg4vm8",
  hasVoucher: "fldtmCcr2OWhL2fah",
  voucherBeds: "fld89pt7c8tmcUyVT",
  landlordKnows: "fldek9cAWS4CBcfTq",
  notice30: "fldDApTVXhjRKqIjW",
  leaseExpired: "fldW07j9VVAQ6tstS",
  voucherReason: "fldkkSpQqXRn8eiWI",
  voucherPeople: "fldyWxTOcjb9Cx15G",
  voucherPeopleWhy: "fldCZdwLBFDpmBBku",
  holderWork: "fldgtfd3h8nT6wmiI",
  authority: "fld00mC1JoIiQxKKf",
  authorityOther: "fldpJ5H8oKaCsFf3N",
  voucherNotes: "fldK6NSYG2rJzKY56",
  voucherAdults: "fldSdx6kzghv3aLln",
  voucherMinors: "fldysHHyJKFf5LKTL",
  voucherMinorsAges: "fldnNVkZj0meN4FoE",
  voucherEviction: "fldKhoCgh9N62Vo1h",
  voucherCourt: "fldpYfjJOzez4fkHV",
  voucherDebts: "fldusJIFvsRq1pptM",
  voucherFelony: "fld4lUoPgAoWgezII",
  days: "fldarsKqX4tvvzZrH",
  times: "fldJklQ2oX9XVMpE2",
  showingDate: "fldOTs8vC8E4oxR0p",
  showingHour: "fldZRSrakvVbM4bmz",
  webQualification: "fldX52WdlJa6PkFT2",
  lastModified: "fld1FdgLiY4WMCLfw",
} as const;

// Registros nuevos por ejecución (cada 5 minutos); el resto sigue en la próxima.
const MAX_IMPORT_PAGES = 2;
const MAX_CHANGE_PAGES = 5;
const MAX_PUSH = 150;
// Revisión completa nocturna: qualifications vinculadas revisadas por ejecución
const FULL_CHUNK = 300;

type Fields = Record<string, unknown>;
type Rec = { id: string; createdTime: string; fields: Fields };
type Qual = { id: string; user_id: string | null; data: QualData; updated_at: string | null };
type Link = {
  qualification_id: string;
  record_id: string;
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
const list = (v: unknown) =>
  Array.isArray(v) ? v.map(text).filter((x): x is string => Boolean(x)) : [];
const str = (v: unknown) => (v == null ? "" : String(v).trim());
function airtablePhone(e164: string | null) {
  if (!e164) return null;
  const parsed = parsePhoneNumberFromString(e164);
  if (!parsed) return e164;
  return parsed.countryCallingCode === "1" ? parsed.formatNational() : parsed.formatInternational();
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
// Representación estable (sin vacíos, listas ordenadas) para comparar y calcular hashes
function stable(d: QualData) {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(d).sort()) {
    const v = d[key];
    if (v == null || v === "" || (Array.isArray(v) && !v.length)) continue;
    out[key] = Array.isArray(v)
      ? v.map((x) => String(x).trim()).sort()
      : typeof v === "string"
        ? v.trim()
        : v;
  }
  return JSON.stringify(out);
}
async function hash(d: QualData) {
  const bytes = new TextEncoder().encode(stable(d));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------- Airtable → web ----------
// "No", "None", "No debts.", "No credit history…" → la respuesta es No
const NO_ANSWER = /^\s*(no|none|n\/?a|nope|nothing)\b/i;
const BOSTON_AREAS = [
  "Dorchester",
  "Roxbury",
  "Mattapan",
  "Jamaica Plain",
  "Hyde Park",
  "East Boston",
  "Charlestown",
  "Brighton",
  "Allston",
  "Roslindale",
  "South Boston",
];
function parseCities(value: string | null) {
  if (!value) return [];
  const found = MA_CITIES.filter(
    (c) => c !== "Other" && new RegExp(`\\b${c.replace(/ /g, "\\s+")}\\b`, "i").test(value),
  );
  if (
    !found.includes("Boston") &&
    BOSTON_AREAS.some((a) => new RegExp(`\\b${a}\\b`, "i").test(value))
  )
    found.unshift("Boston");
  return found.length ? found : ["Other"];
}
function bedrooms(v: unknown) {
  const s = text(v);
  if (!s) return null;
  return /^(0|studio|0 \/ studio)$/i.test(s) ? "0 / Studio" : s;
}
function pets(v: unknown) {
  const s = text(v);
  if (s === "Dog & Cat") return "Cat & Dog";
  if (s === "No") return "I don't have";
  return s;
}
const VOUCHER_NAMES: Record<string, string> = {
  "Section 8 / Housing Choice Voucher (HCV)":
    "Section 8 (S8) Voucher / Housing Choice Voucher (HCV)",
  "Project-Based Section 8 (PBV)": "Project-Based Voucher (PBV) / Project-Based Section 8",
  RAFT: "RAFT — Residential Assistance for Families in Transition",
};
function yesNoExplained(d: QualData, value: unknown, yesKey: string, explanationKey: string) {
  const s = text(value);
  if (!s) return;
  if (NO_ANSWER.test(s)) d[yesKey] = "No";
  else {
    d[yesKey] = "Yes";
    if (!/^yes[.!\s]*$/i.test(s)) d[explanationKey] = s;
  }
}
// "0" menores no es una opción del formulario (la pregunta se oculta cuando todos son adultos)
const count = (v: unknown) => {
  const s = text(v);
  return s === "0" ? null : s;
};
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : parseFloat(str(v).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : null;
};

// Solo los campos de la ruta activa (estándar o voucher) que están visibles
export function pruneQualification(d: QualData): QualData {
  const out: QualData = {};
  for (const page of activePath(d))
    for (const [key, field] of Object.entries(QUALIFICATION_PAGES[page].fields)) {
      if (!isFieldVisible(field, d)) continue;
      const v = d[key];
      if (field.type === "checkbox") out[key] = hasVoucher({ has_voucher: v });
      else if (v == null || v === "" || (Array.isArray(v) && !v.length)) continue;
      else out[key] = v;
    }
  return out;
}

export function qualificationFromAirtable(f: Fields): QualData {
  const d: QualData = {};
  const set = (key: string, v: unknown) => {
    if (v != null && v !== "" && !(Array.isArray(v) && !v.length)) d[key] = v;
  };
  set("name", text(f[Q.name]));
  set("last_name", text(f[Q.last]));
  set("phone", normalizePhone(f[Q.number]));
  set("email", normalizeEmail(f[Q.email]));
  set("cities", parseCities(text(f[Q.city])));
  const assistance = text(f[Q.govAssist]);
  // El check de Airtable también se marca con Raft/HomeBase: el tipo de asistencia decide.
  const voucher = assistance ? !/^no$/i.test(assistance) : f[Q.hasVoucher] === true;
  d["has_voucher"] = voucher;
  if (voucher && assistance && !/^no$/i.test(assistance))
    set("voucher_type", VOUCHER_NAMES[assistance] ?? assistance);
  // Ruta estándar
  set("bedrooms", bedrooms(f[Q.bedrooms]));
  set("rent_budget", text(f[Q.budget]));
  set("move_in_date", text(f[Q.moveIn]));
  set("move_reason", text(f[Q.moveReason]));
  set("parking_importance", text(f[Q.parking]));
  set("preferred_floor", text(f[Q.floor]));
  set("pet_type", pets(f[Q.pets]));
  set("pet_type_other", text(f[Q.petOther]));
  set("people_count", text(f[Q.people]));
  set("adults_count", text(f[Q.adults]));
  set("minors_count", count(f[Q.minors]));
  set("minors_ages", text(f[Q.minorsAges]));
  set("all_adults_employed", text(f[Q.allWork]));
  set("employed_count", text(f[Q.peopleWork]));
  set("monthly_income", num(f[Q.income]));
  set("income_verification", list(f[Q.verify]));
  const otherIncome = text(f[Q.verifyOther]);
  if (otherIncome && /[a-z]/i.test(otherIncome)) set("income_other_explanation", otherIncome);
  set("credit_score", text(f[Q.credit]));
  set("ssn_itin_status", text(f[Q.ssn]));
  set("can_provide_references", text(f[Q.refs]));
  set("references_explanation", text(f[Q.refsWhy]));
  yesNoExplained(d, f[Q.eviction], "had_eviction", "eviction_explanation");
  yesNoExplained(d, f[Q.court], "housing_court_history", "housing_court_explanation");
  yesNoExplained(d, f[Q.debts], "outstanding_debts", "outstanding_debts_explanation");
  yesNoExplained(d, f[Q.felony], "felony_convictions", "felony_explanation");
  set("background_notes", text(f[Q.notes]));
  // Ruta voucher
  set("voucher_bedrooms", bedrooms(f[Q.voucherBeds]) ?? bedrooms(f[Q.bedrooms]));
  set("landlord_knows", text(f[Q.landlordKnows]));
  set("given_30day_notice", text(f[Q.notice30]));
  set("current_lease_expired", text(f[Q.leaseExpired]));
  set("voucher_move_reason", text(f[Q.voucherReason]) ?? text(f[Q.moveReason]));
  set("voucher_household_size", text(f[Q.voucherPeople]));
  const membersWhy = text(f[Q.voucherPeopleWhy]);
  if (membersWhy && !NO_ANSWER.test(membersWhy)) {
    d["all_members_on_voucher"] = "No";
    d["members_explanation"] = membersWhy;
  }
  set("voucher_adults_count", text(f[Q.voucherAdults]));
  set("voucher_minors_count", count(f[Q.voucherMinors]));
  set("voucher_minors_ages", text(f[Q.voucherMinorsAges]));
  yesNoExplained(d, f[Q.voucherEviction], "voucher_had_eviction", "voucher_eviction_explanation");
  yesNoExplained(
    d,
    f[Q.voucherCourt],
    "voucher_housing_court_history",
    "voucher_housing_court_explanation",
  );
  yesNoExplained(
    d,
    f[Q.voucherDebts],
    "voucher_outstanding_debts",
    "voucher_outstanding_debts_explanation",
  );
  yesNoExplained(d, f[Q.voucherFelony], "voucher_felony_convictions", "voucher_felony_explanation");
  set("head_of_household_working", text(f[Q.holderWork]));
  set("voucher_credit_score", text(f[Q.credit]));
  set("housing_authority", text(f[Q.authority]));
  set("authority_other_explanation", text(f[Q.authorityOther]));
  set("voucher_notes", text(f[Q.voucherNotes]) ?? text(f[Q.notes]));
  // Showing
  set("available_days", list(f[Q.days]));
  set("available_time", text(f[Q.times]));
  const showingDate = text(f[Q.showingDate]);
  d["schedule_now"] = showingDate ? "Yes" : "No";
  set("showing_date", showingDate);
  set("showing_time", text(f[Q.showingHour]));
  return pruneQualification(upgradeQualificationData(d));
}

// ---------- web → Airtable ----------
// exact: se compara con el valor guardado en Airtable (no con lo que la web lee de él),
// para campos que Airtable comparte entre los dos caminos o que la web no lee.
type Entry = { keys: string[]; fid: string; air: (d: QualData) => unknown; exact?: boolean };
const plain = (key: string, fid: string): Entry => ({
  keys: [key],
  fid,
  air: (d) => str(d[key]) || null,
});
const many = (key: string, fid: string): Entry => ({
  keys: [key],
  fid,
  air: (d) => (Array.isArray(d[key]) ? (d[key] as unknown[]).map(String) : []),
});
const numeric = (key: string, fid: string): Entry => ({
  keys: [key],
  fid,
  air: (d) => num(d[key]),
});
const explained = (yesKey: string, explanationKey: string, fid: string): Entry => ({
  keys: [yesKey, explanationKey],
  fid,
  air: (d) =>
    str(d[yesKey]) === "No"
      ? "No"
      : str(d[yesKey]) === "Yes"
        ? str(d[explanationKey]) || "Yes"
        : null,
});
const ENTRIES: Entry[] = [
  plain("name", Q.name),
  plain("last_name", Q.last),
  { keys: ["phone"], fid: Q.number, air: (d) => airtablePhone(normalizePhone(d["phone"])) },
  { keys: ["email"], fid: Q.email, air: (d) => normalizeEmail(d["email"]) },
  {
    keys: ["cities"],
    fid: Q.city,
    air: (d) => (Array.isArray(d["cities"]) ? (d["cities"] as unknown[]).join(", ") : "") || null,
  },
  {
    keys: ["has_voucher", "has_raft", "has_homebase"],
    fid: Q.hasVoucher,
    air: (d) => hasVoucher(d) || d["has_raft"] === true || d["has_homebase"] === true,
    exact: true,
  },
  {
    keys: ["has_voucher", "voucher_type"],
    fid: Q.govAssist,
    air: (d) => (hasVoucher(d) ? str(d["voucher_type"]) || null : "No"),
  },
  plain("bedrooms", Q.bedrooms),
  plain("rent_budget", Q.budget),
  plain("move_in_date", Q.moveIn),
  plain("move_reason", Q.moveReason),
  plain("parking_importance", Q.parking),
  plain("preferred_floor", Q.floor),
  plain("pet_type", Q.pets),
  plain("pet_type_other", Q.petOther),
  plain("people_count", Q.people),
  plain("adults_count", Q.adults),
  plain("minors_count", Q.minors),
  plain("minors_ages", Q.minorsAges),
  plain("all_adults_employed", Q.allWork),
  plain("employed_count", Q.peopleWork),
  numeric("monthly_income", Q.income),
  many("income_verification", Q.verify),
  plain("income_other_explanation", Q.verifyOther),
  plain("credit_score", Q.credit),
  plain("ssn_itin_status", Q.ssn),
  plain("can_provide_references", Q.refs),
  plain("references_explanation", Q.refsWhy),
  explained("had_eviction", "eviction_explanation", Q.eviction),
  explained("housing_court_history", "housing_court_explanation", Q.court),
  explained("outstanding_debts", "outstanding_debts_explanation", Q.debts),
  explained("felony_convictions", "felony_explanation", Q.felony),
  plain("background_notes", Q.notes),
  plain("voucher_bedrooms", Q.voucherBeds),
  // Como hacía Tally: "Bedrooms", "Razon Moving" y "Credit Score" llevan el valor final
  // de cualquiera de los dos caminos (estándar o voucher).
  { ...plain("voucher_bedrooms", Q.bedrooms), exact: true },
  plain("landlord_knows", Q.landlordKnows),
  plain("given_30day_notice", Q.notice30),
  plain("current_lease_expired", Q.leaseExpired),
  plain("voucher_move_reason", Q.voucherReason),
  { ...plain("voucher_move_reason", Q.moveReason), exact: true },
  plain("voucher_household_size", Q.voucherPeople),
  plain("voucher_adults_count", Q.voucherAdults),
  plain("voucher_minors_count", Q.voucherMinors),
  plain("voucher_minors_ages", Q.voucherMinorsAges),
  explained("voucher_had_eviction", "voucher_eviction_explanation", Q.voucherEviction),
  explained("voucher_housing_court_history", "voucher_housing_court_explanation", Q.voucherCourt),
  explained("voucher_outstanding_debts", "voucher_outstanding_debts_explanation", Q.voucherDebts),
  explained("voucher_felony_convictions", "voucher_felony_explanation", Q.voucherFelony),
  plain("members_explanation", Q.voucherPeopleWhy),
  plain("head_of_household_working", Q.holderWork),
  plain("voucher_credit_score", Q.credit),
  plain("housing_authority", Q.authority),
  plain("authority_other_explanation", Q.authorityOther),
  plain("voucher_notes", Q.voucherNotes),
  many("available_days", Q.days),
  plain("available_time", Q.times),
  plain("showing_date", Q.showingDate),
  plain("showing_time", Q.showingHour),
];
// Campos de la web que vienen de Airtable (los demás solo existen en la web y se conservan)
// Raft y HomeBase solo existen en la web (en Airtable comparten el check con el voucher)
const WEB_ONLY = ["has_raft", "has_homebase"];
const COVERED = new Set(
  (
    [...ENTRIES.flatMap((e) => e.keys), "all_members_on_voucher", "schedule_now"] as string[]
  ).filter((k) => !WEB_ONLY.includes(k)),
);

function visibleKeys(d: QualData) {
  const keys = new Set<string>();
  for (const page of activePath(d))
    for (const [key, field] of Object.entries(QUALIFICATION_PAGES[page].fields))
      if (isFieldVisible(field, d)) keys.add(key);
  return keys;
}
const same = (a: unknown, b: unknown) =>
  JSON.stringify(Array.isArray(a) ? [...a].sort() : (a ?? null)) ===
  JSON.stringify(Array.isArray(b) ? [...b].sort() : (b ?? null));

// Campos a escribir en Airtable: solo los de la web que cambiaron frente a lo que hay en Airtable.
export function airtableChanges(
  web: QualData,
  current: QualData | null,
  raw: Fields | null = null,
): Fields {
  const visible = visibleKeys(web);
  const out: Fields = {};
  for (const entry of ENTRIES) {
    if (!entry.keys.some((k) => visible.has(k))) continue;
    const value = entry.air(web);
    if (entry.exact && raw) {
      const stored = typeof value === "boolean" ? raw[entry.fid] === true : text(raw[entry.fid]);
      if (same(value, stored)) continue;
    } else if (current && same(value, entry.air(current))) continue;
    if (!current && (value == null || (Array.isArray(value) && !value.length))) continue;
    out[entry.fid] = value;
  }
  // Lo que en la web ya no aplica (el otro camino, voucher o estándar, y las preguntas
  // condicionales que quedaron ocultas) se borra también en Airtable.
  if (raw) {
    const inUse = new Set(
      ENTRIES.filter((e) => e.keys.some((k) => visible.has(k))).map((e) => e.fid),
    );
    for (const entry of ENTRIES) {
      if (inUse.has(entry.fid) || entry.fid in out) continue;
      const stored = raw[entry.fid];
      const filled =
        stored != null &&
        stored !== "" &&
        stored !== false &&
        !(Array.isArray(stored) && !stored.length);
      if (!filled) continue;
      out[entry.fid] = Array.isArray(stored) ? [] : typeof stored === "boolean" ? false : null;
    }
  }
  return out;
}

// Lo de Airtable reemplaza los campos que vienen de Airtable; los que son solo de la web se conservan.
export function mergeFromAirtable(web: QualData, air: QualData): QualData {
  const merged: QualData = {};
  for (const [k, v] of Object.entries(web)) if (!COVERED.has(k)) merged[k] = v;
  const incoming: QualData = { ...air };
  for (const k of WEB_ONLY) delete incoming[k];
  return pruneQualification({ ...merged, ...incoming });
}

// ---------- Airtable API ----------
const FIELD_PARAMS = Object.values(Q)
  .map((id) => `fields%5B%5D=${id}`)
  .join("&");
async function listRecords(formula: string, maxPages: number) {
  const records: Rec[] = [];
  let offset: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const body = (await airtable(
      `?pageSize=100&returnFieldsByFieldId=true&${FIELD_PARAMS}&filterByFormula=${encodeURIComponent(formula)}${offset ? `&offset=${encodeURIComponent(offset)}` : ""}`,
    )) as { records: Rec[]; offset?: string };
    records.push(...body.records);
    offset = body.offset;
    if (!offset) return { records, more: false };
  }
  return { records, more: true };
}
async function recordsById(ids: string[]) {
  const out = new Map<string, Rec>();
  for (const part of chunks(ids, 40)) {
    const formula = `OR(${part.map((id) => `RECORD_ID()='${id}'`).join(",")})`;
    const { records } = await listRecords(formula, 1);
    for (const r of records) out.set(r.id, r);
  }
  return out;
}
async function patchRecords(items: { id: string; fields: Fields }[]) {
  const out: Rec[] = [];
  for (const part of chunks(items, 10)) {
    const body = (await airtable("", {
      method: "PATCH",
      body: JSON.stringify({ records: part, typecast: true, returnFieldsByFieldId: true }),
    })) as { records: Rec[] };
    out.push(...body.records);
  }
  return out;
}
async function createRecords(items: Fields[]) {
  const out: Rec[] = [];
  for (const part of chunks(items, 10)) {
    const body = (await airtable("", {
      method: "POST",
      body: JSON.stringify({
        records: part.map((fields) => ({ fields })),
        typecast: true,
        returnFieldsByFieldId: true,
      }),
    })) as { records: Rec[] };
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
async function linkRow(qualificationId: string, rec: Rec, webData: QualData) {
  return {
    qualification_id: qualificationId,
    record_id: rec.id,
    airtable_hash: await hash(qualificationFromAirtable(rec.fields)),
    web_hash: await hash(webData),
    synced_at: new Date().toISOString(),
  };
}
async function saveLinks(rows: Awaited<ReturnType<typeof linkRow>>[]) {
  for (const part of chunks(rows, 200)) {
    if (!part.length) continue;
    const r = await supabaseAdmin
      .from("airtable_qualification_links")
      .upsert(part, { onConflict: "qualification_id" });
    if (r.error) throw new Error(`Couldn't save qualification links: ${r.error.message}`);
  }
}
async function setWebData(id: string, data: QualData) {
  const r = await supabaseAdmin
    .from("qualifications")
    .update({ data: data as Exclude<Json, null> })
    .eq("id", id)
    .select("updated_at")
    .single();
  if (r.error) throw new Error(`Qualification ${id}: ${r.error.message}`);
  return r.data.updated_at;
}
function newRecordFields(q: Qual): Fields {
  return {
    ...airtableChanges(q.data, null),
    [Q.createDate]: (q.updated_at ?? new Date().toISOString()).slice(0, 10),
    [Q.webQualification]: q.id,
  };
}
const airtableIsNewer = (rec: Rec, webUpdatedAt: string | null) => {
  const air = text(rec.fields[Q.lastModified]) ?? rec.createdTime;
  return !webUpdatedAt || new Date(air).getTime() > new Date(webUpdatedAt).getTime();
};

// Envía a Airtable una qualification recién guardada en la web (no falla el guardado si Airtable falla).
export async function pushQualification(id: string) {
  if (!process.env["AIRTABLE_TOKEN"]) return;
  const [row, link, state] = await Promise.all([
    supabaseAdmin
      .from("qualifications")
      .select("id,user_id,data,updated_at")
      .eq("id", id)
      .maybeSingle(),
    supabaseAdmin
      .from("airtable_qualification_links")
      .select("record_id")
      .eq("qualification_id", id)
      .maybeSingle(),
    supabaseAdmin
      .from("airtable_qualifications_state")
      .select("import_done")
      .eq("id", 1)
      .maybeSingle(),
  ]);
  if (!row.data || link.error || state.error) return;
  const q = { ...row.data, data: (row.data.data ?? {}) as QualData } as Qual;
  if (link.data) {
    const current = (await recordsById([link.data.record_id])).get(link.data.record_id);
    if (!current) return;
    const changes = airtableChanges(
      q.data,
      qualificationFromAirtable(current.fields),
      current.fields,
    );
    const [rec] = Object.keys(changes).length
      ? await patchRecords([{ id: current.id, fields: changes }])
      : [current];
    if (rec) await saveLinks([await linkRow(q.id, rec, q.data)]);
  } else if (state.data?.import_done) {
    // Hasta terminar la importación no se crean registros, para no duplicar a quien ya está en Airtable.
    const [rec] = await createRecords([newRecordFields(q)]);
    if (rec) await saveLinks([await linkRow(q.id, rec, q.data)]);
  }
}

export type QualificationsSyncResult = {
  skipped?: boolean;
  imported: number;
  linkedToClients: number;
  updatedWeb: number;
  updatedAirtable: number;
  createdAirtable: number;
  importPending: boolean;
  /** Revisión completa en curso: revisadas en esta ejecución y las que faltan */
  fullCheck?: { checked: number; remaining: number };
  errors: string[];
};

export async function runQualificationsSync(): Promise<QualificationsSyncResult> {
  const result: QualificationsSyncResult = {
    imported: 0,
    linkedToClients: 0,
    updatedWeb: 0,
    updatedAirtable: 0,
    createdAirtable: 0,
    importPending: false,
    errors: [],
  };
  const lock = await supabaseAdmin.rpc("airtable_qualifications_begin");
  if (lock.error)
    throw new Error(
      `Qualifications sync isn't set up. Run docs/sql/paso-26-qualifications-airtable.sql in Supabase. (${lock.error.message})`,
    );
  if (lock.data !== true) return { ...result, skipped: true };
  const startedAt = new Date();
  const run = await supabaseAdmin
    .from("airtable_sync_runs")
    .insert({ trigger: "qualifications" })
    .select("id")
    .single();
  try {
    const companyId = await operatorCompany();
    const [roles, profiles, accounts, quals, links, state] = await Promise.all([
      pages<{ user_id: string; role: string }>((a, b) =>
        supabaseAdmin.from("user_roles").select("user_id,role").order("user_id").range(a, b),
      ),
      pages<{ id: string; email: string | null; phone: string | null }>((a, b) =>
        supabaseAdmin.from("profiles").select("id,email,phone").order("id").range(a, b),
      ),
      pages<{ user_id: string; login_phone: string | null }>((a, b) =>
        supabaseAdmin
          .from("client_accounts")
          .select("user_id,login_phone")
          .order("user_id")
          .range(a, b),
      ),
      pages<Qual>(
        (a, b) =>
          supabaseAdmin
            .from("qualifications")
            .select("id,user_id,data,updated_at")
            .order("id")
            .range(a, b) as unknown as PromiseLike<{
            data: Qual[] | null;
            error: { message: string } | null;
          }>,
      ),
      pages<Link>((a, b) =>
        supabaseAdmin
          .from("airtable_qualification_links")
          .select("qualification_id,record_id,airtable_hash,web_hash")
          .order("qualification_id")
          .range(a, b),
      ),
      supabaseAdmin.from("airtable_qualifications_state").select("*").eq("id", 1).maybeSingle(),
    ]);

    // Clientes "puros" (sin otro rol), por email y teléfono
    const roleSets = new Map<string, Set<string>>();
    for (const r of roles)
      (roleSets.get(r.user_id) ?? roleSets.set(r.user_id, new Set()).get(r.user_id)!).add(r.role);
    const isClient = (id: string) => {
      const set = roleSets.get(id);
      return Boolean(set && set.size > 0 && [...set].every((r) => r === "client"));
    };
    const userByEmail = new Map<string, string>();
    const userByPhone = new Map<string, string>();
    for (const p of profiles) {
      if (!isClient(p.id)) continue;
      const e = normalizeEmail(p.email);
      if (e) userByEmail.set(e, p.id);
      const ph = normalizePhone(p.phone);
      if (ph && !userByPhone.has(ph)) userByPhone.set(ph, p.id);
    }
    for (const a of accounts)
      if (a.login_phone && isClient(a.user_id)) userByPhone.set(a.login_phone, a.user_id);

    const qualById = new Map(quals.map((q) => [q.id, { ...q, data: (q.data ?? {}) as QualData }]));
    const qualByUser = new Map<string, string>();
    for (const q of quals) if (q.user_id) qualByUser.set(q.user_id, q.id);
    const linkByQual = new Map(links.map((l) => [l.qualification_id, l]));
    const linkUpdates: Awaited<ReturnType<typeof linkRow>>[] = [];
    const marks: { id: string; fields: Fields }[] = [];

    // ---------- A) Registros nuevos de Airtable (sin "Web Qualification") → web ----------
    const fresh = await listRecords(`{Web Qualification} = ''`, MAX_IMPORT_PAGES);
    // Los más antiguos primero: si una persona tiene varios, el más reciente queda vinculado al cliente.
    fresh.records.sort((a, b) => a.createdTime.localeCompare(b.createdTime));
    const linkedRecords = new Map(links.map((l) => [l.record_id, l.qualification_id]));
    const pendingInserts: { id: string; rec: Rec; air: QualData; owner: string | null }[] = [];
    for (const rec of fresh.records) {
      // Ya vinculado (una ejecución anterior no alcanzó a marcarlo): solo se marca.
      const already = linkedRecords.get(rec.id);
      if (already) {
        marks.push({ id: rec.id, fields: { [Q.webQualification]: already } });
        continue;
      }
      const air = qualificationFromAirtable(rec.fields);
      const email = normalizeEmail(air["email"]);
      const phone = normalizePhone(air["phone"]);
      const userId = (email && userByEmail.get(email)) || (phone && userByPhone.get(phone)) || null;
      const existingId = userId ? qualByUser.get(userId) : undefined;
      const existing = existingId ? qualById.get(existingId) : undefined;
      if (existing && !linkByQual.has(existing.id)) {
        // El cliente ya tenía una qualification en la web sin vincular: se unen y gana la más reciente.
        let webData = existing.data;
        if (airtableIsNewer(rec, existing.updated_at)) {
          webData = mergeFromAirtable(existing.data, air);
          existing.updated_at = await setWebData(existing.id, webData);
          existing.data = webData;
          result.updatedWeb += 1;
        } else {
          const changes = airtableChanges(webData, air, rec.fields);
          if (Object.keys(changes).length) {
            const [patched] = await patchRecords([{ id: rec.id, fields: changes }]);
            if (patched) rec.fields = { ...rec.fields, ...patched.fields };
            result.updatedAirtable += 1;
          }
        }
        const row = await linkRow(existing.id, rec, webData);
        linkUpdates.push(row);
        linkByQual.set(existing.id, row);
        marks.push({ id: rec.id, fields: { [Q.webQualification]: existing.id } });
        result.linkedToClients += 1;
        continue;
      }
      // Cliente sin qualification → se le crea. Si ya tiene una vinculada, o no hay cliente → walk-in.
      // Se guardan todas juntas al final del recorrido (mucho más rápido que una por una).
      const owner = userId && !existing && !qualByUser.has(userId) ? userId : null;
      const id = crypto.randomUUID();
      pendingInserts.push({ id, rec, air, owner });
      if (owner) qualByUser.set(owner, id);
    }
    for (const part of chunks(pendingInserts, 100)) {
      const inserted = await supabaseAdmin
        .from("qualifications")
        .insert(
          part.map((n) => ({
            id: n.id,
            user_id: n.owner,
            data: n.air as Exclude<Json, null>,
            company_id: companyId,
          })),
        )
        .select("id,updated_at");
      if (inserted.error) {
        const reason = inserted.error.message.slice(0, 120);
        result.errors.push(`Import: ${reason}`);
        for (const n of part) if (n.owner) qualByUser.delete(n.owner);
        continue;
      }
      const updatedAt = new Map((inserted.data ?? []).map((r) => [r.id, r.updated_at]));
      const owners = part.filter((n) => n.owner).map((n) => n.owner!);
      if (owners.length)
        await supabaseAdmin.from("company_clients").upsert(
          owners.map((client_id) => ({ company_id: companyId, client_id, source: "manual" })),
          { onConflict: "company_id,client_id", ignoreDuplicates: true },
        );
      for (const n of part) {
        const q: Qual = {
          id: n.id,
          user_id: n.owner,
          data: n.air,
          updated_at: updatedAt.get(n.id) ?? null,
        };
        qualById.set(q.id, q);
        const row = await linkRow(q.id, n.rec, n.air);
        linkUpdates.push(row);
        linkByQual.set(q.id, row);
        marks.push({ id: n.rec.id, fields: { [Q.webQualification]: q.id } });
        result.imported += 1;
        if (n.owner) result.linkedToClients += 1;
      }
    }
    if (fresh.more) result.importPending = true;
    // Primero se guardan los vínculos y luego se marca Airtable, para no importar dos veces.
    await saveLinks(linkUpdates.splice(0));
    if (marks.length) await patchRecords(marks);

    // ---------- B) Cambios en Airtable → web ----------
    const handled = new Set<string>();
    const seen = new Set<string>();
    const linkByRecord = new Map([...linkByQual.values()].map((l) => [l.record_id, l]));
    const applyRecord = async (rec: Rec) => {
      seen.add(rec.id);
      const link = linkByRecord.get(rec.id);
      const q = link ? qualById.get(link.qualification_id) : undefined;
      if (!link || !q) return;
      const air = qualificationFromAirtable(rec.fields);
      const airHash = await hash(air);
      if (airHash === link.airtable_hash) return;
      handled.add(q.id);
      const webChanged = (await hash(q.data)) !== link.web_hash;
      if (webChanged && !airtableIsNewer(rec, q.updated_at)) return; // la web gana: va en el paso C
      const webData = mergeFromAirtable(q.data, air);
      if (stable(webData) !== stable(q.data)) {
        q.updated_at = await setWebData(q.id, webData);
        q.data = webData;
        result.updatedWeb += 1;
      }
      const row = await linkRow(q.id, rec, webData);
      linkUpdates.push(row);
      linkByQual.set(q.id, row);
    };
    let fullCursor = (state.data?.full_cursor ?? null) as string | null;
    const since = state.data?.modified_since ?? null;
    if (since) {
      const changed = await listRecords(
        `AND({Web Qualification} != '', IS_AFTER(LAST_MODIFIED_TIME(), '${new Date(since).toISOString()}'))`,
        MAX_CHANGE_PAGES,
      );
      for (const rec of changed.records) await applyRecord(rec);
      // Demasiados cambios para una sola vez: el resto lo cubre la revisión completa.
      if (changed.more && fullCursor === null) fullCursor = "";
      await saveLinks(linkUpdates.splice(0));
    }

    // ---------- B2) Revisión completa (cada noche): todas las vinculadas, por partes ----------
    if (fullCursor !== null) {
      const cursor = fullCursor;
      const ordered = [...linkByQual.values()]
        .filter((l) => l.qualification_id > cursor)
        .sort((a, b) => (a.qualification_id < b.qualification_id ? -1 : 1));
      const part = ordered.slice(0, FULL_CHUNK);
      const current = await recordsById(part.map((l) => l.record_id).filter((id) => !seen.has(id)));
      for (const rec of current.values()) await applyRecord(rec);
      await saveLinks(linkUpdates.splice(0));
      result.fullCheck = { checked: part.length, remaining: ordered.length - part.length };
      const done = part.length === ordered.length;
      await supabaseAdmin
        .from("airtable_qualifications_state")
        .update(
          done
            ? { full_cursor: null, full_done_at: new Date().toISOString() }
            : { full_cursor: part[part.length - 1]!.qualification_id },
        )
        .eq("id", 1);
    }

    // ---------- C) Cambios de la web → Airtable ----------
    const pending: { q: Qual; link: Link }[] = [];
    for (const link of linkByQual.values()) {
      const q = qualById.get(link.qualification_id);
      if (q && (await hash(q.data)) !== link.web_hash) pending.push({ q, link });
    }
    const pushNow = pending.slice(0, MAX_PUSH);
    if (pushNow.length) {
      const current = await recordsById(pushNow.map((p) => p.link.record_id));
      const patches: { id: string; fields: Fields }[] = [];
      for (const { q, link } of pushNow) {
        const rec = current.get(link.record_id);
        if (!rec) continue;
        const air = qualificationFromAirtable(rec.fields);
        // Si también cambió en Airtable y Airtable es más reciente, gana Airtable.
        if (
          !handled.has(q.id) &&
          (await hash(air)) !== link.airtable_hash &&
          airtableIsNewer(rec, q.updated_at)
        ) {
          const webData = mergeFromAirtable(q.data, air);
          q.updated_at = await setWebData(q.id, webData);
          q.data = webData;
          result.updatedWeb += 1;
          linkUpdates.push(await linkRow(q.id, rec, webData));
          continue;
        }
        const changes = airtableChanges(q.data, air, rec.fields);
        if (Object.keys(changes).length) patches.push({ id: rec.id, fields: changes });
        else linkUpdates.push(await linkRow(q.id, rec, q.data));
      }
      const patched = await patchRecords(patches);
      const byId = new Map(patched.map((r) => [r.id, r]));
      for (const { q, link } of pushNow) {
        const rec = byId.get(link.record_id);
        if (rec) linkUpdates.push(await linkRow(q.id, rec, q.data));
      }
      result.updatedAirtable += patched.length;
    }

    // ---------- D) Qualifications de la web sin registro en Airtable → registro nuevo ----------
    // Solo cuando ya se importó todo lo de Airtable, para no duplicar.
    const importDone = !result.importPending;
    if (importDone) {
      const unlinked = [...qualById.values()].filter((q) => !linkByQual.has(q.id));
      const createNow = unlinked.slice(0, Math.max(0, MAX_PUSH - pushNow.length));
      if (createNow.length) {
        const created = await createRecords(createNow.map(newRecordFields));
        for (let i = 0; i < created.length; i++)
          linkUpdates.push(await linkRow(createNow[i]!.id, created[i]!, createNow[i]!.data));
        result.createdAirtable += created.length;
      }
    }
    await saveLinks(linkUpdates.splice(0));

    // Próxima búsqueda de cambios: desde el inicio de esta ejecución (con margen)
    await supabaseAdmin
      .from("airtable_qualifications_state")
      .update({
        import_done: importDone,
        modified_since: new Date(startedAt.getTime() - 2 * 60 * 1000).toISOString(),
      })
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
          imported: result.imported,
          updated_web: result.updatedWeb,
          updated_airtable: result.updatedAirtable,
          created_airtable: result.createdAirtable,
          pending: result.importPending ? 1 : 0,
          errors: result.errors.slice(0, 20),
        })
        .eq("id", run.data.id);
    await supabaseAdmin.rpc("airtable_qualifications_end");
  }
  return result;
}
