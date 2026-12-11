// Filtros y columnas de la lista de qualifications (al estilo Airtable).
// Cada pregunta del formulario se puede usar como filtro y como columna.
import { QUALIFICATION_PAGES, type FieldDef, type PageKey } from "@/lib/forms/qualification-schema";

// Nombres cortos para filtros y columnas (las preguntas completas son muy largas)
export const SHORT_LABELS: Record<string, string> = {
  name: "First name",
  last_name: "Last name",
  phone: "Phone",
  email: "Email",
  cities: "Cities",
  has_voucher: "Has voucher",
  has_raft: "Has Raft",
  has_homebase: "Has HomeBase",
  voucher_type: "Voucher type",
  voucher_type_other: "Voucher type details",
  bedrooms: "Bedrooms",
  rent_budget: "Rent budget",
  move_in_date: "Move-in date",
  move_reason: "Reason for moving",
  parking_importance: "Parking",
  laundry_importance: "Laundry",
  preferred_floor: "Preferred floor",
  pet_type: "Pets",
  pet_type_other: "Other pet",
  people_count: "People",
  adults_count: "Adults",
  minors_count: "Minors",
  minors_ages: "Minors' ages",
  all_adults_employed: "All adults employed",
  employed_count: "Adults employed",
  monthly_income: "Monthly income",
  income_verification: "Income verification",
  income_other_explanation: "Other income proof",
  credit_score: "Credit score",
  ssn_itin_status: "SSN / ITIN",
  can_provide_references: "Landlord references",
  references_explanation: "No references reason",
  had_eviction: "Eviction",
  eviction_explanation: "Eviction details",
  housing_court_history: "Housing court",
  housing_court_explanation: "Housing court details",
  outstanding_debts: "Outstanding debts",
  outstanding_debts_explanation: "Debt details",
  felony_convictions: "Felony convictions",
  felony_explanation: "Felony details",
  background_notes: "Background notes",
  voucher_bedrooms: "Voucher bedrooms",
  landlord_knows: "Landlord knows",
  given_30day_notice: "30-day notice given",
  current_lease_expired: "Lease expired",
  voucher_move_reason: "Voucher moving reason",
  voucher_household_size: "Voucher household size",
  all_members_on_voucher: "All members on voucher",
  members_explanation: "Members explanation",
  voucher_adults_count: "Voucher adults",
  voucher_minors_count: "Voucher minors",
  voucher_minors_ages: "Voucher minors' ages",
  head_of_household_working: "Head of household working",
  voucher_credit_score: "Voucher credit score",
  housing_authority: "Housing authority",
  authority_other_explanation: "Other housing authority",
  voucher_had_eviction: "Voucher eviction",
  voucher_eviction_explanation: "Voucher eviction details",
  voucher_housing_court_history: "Voucher housing court",
  voucher_housing_court_explanation: "Voucher housing court details",
  voucher_outstanding_debts: "Voucher outstanding debts",
  voucher_outstanding_debts_explanation: "Voucher debt details",
  voucher_felony_convictions: "Voucher felony convictions",
  voucher_felony_explanation: "Voucher felony details",
  voucher_notes: "Voucher notes",
  available_days: "Available days",
  available_time: "Available time",
  schedule_now: "Wants a showing",
  showing_date: "Showing date",
  showing_time: "Showing time",
};

export type QualField = {
  key: string;
  field: FieldDef;
  label: string;
  page: PageKey;
  group: string;
};

// Todos los campos del formulario, en orden (sin el check de voucher, que va en "Type")
export const QUAL_FIELDS: QualField[] = (Object.keys(QUALIFICATION_PAGES) as PageKey[]).flatMap(
  (page) =>
    Object.entries(QUALIFICATION_PAGES[page].fields)
      .filter(([key]) => key !== "has_voucher")
      .map(([key, field]) => ({
        key,
        field,
        page,
        label: SHORT_LABELS[key] ?? key,
        group: QUALIFICATION_PAGES[page].title,
      })),
);
export const qualField = (key: string) => QUAL_FIELDS.find((f) => f.key === key);

// ---------- filtros ----------
// Valores en la URL: texto "contiene", opción exacta, rango de fechas "desde..hasta",
// rango de números "mín..máx".
export type QualFilterId = "type" | "updated" | `field:${string}`;
export const BASE_FILTERS: { id: QualFilterId; label: string }[] = [
  { id: "type", label: "Type" },
  { id: "updated", label: "Last update" },
];
export const DATE_RANGE = /^(\d{4}-\d{2}-\d{2})?\.\.(\d{4}-\d{2}-\d{2})?$/;
export const NUMBER_RANGE = /^(\d{1,12}(?:\.\d{1,2})?)?\.\.(\d{1,12}(?:\.\d{1,2})?)?$/;
export function splitRange(value: string | undefined) {
  const [from = "", to = ""] = (value ?? "").split("..");
  return { from, to };
}
export function joinRange(from: string, to: string) {
  return from || to ? `${from}..${to}` : "";
}
// ¿El valor tiene la forma correcta para ese campo?
export function validFieldFilter(key: string, value: string) {
  const f = qualField(key);
  if (!f || !value) return false;
  if (f.field.type === "date") return DATE_RANGE.test(value) && value !== "..";
  if (f.field.type === "number") return NUMBER_RANGE.test(value) && value !== "..";
  if (f.field.type === "checkbox") return value === "yes" || value === "no";
  return value.length <= 200;
}

// ---------- columnas ----------
export type QualColumnKey = string;
export type QualColumn = { key: QualColumnKey; label: string; group: string; default?: boolean };
export const QUAL_COLUMNS: QualColumn[] = [
  { key: "applicant", label: "Applicant", group: "General", default: true },
  { key: "email", label: "Email", group: "General", default: true },
  { key: "type", label: "Type", group: "General", default: true },
  { key: "editor", label: "Last edited by", group: "General", default: true },
  { key: "updated", label: "Last update", group: "General", default: true },
  { key: "submitted", label: "Submitted", group: "General" },
  { key: "airtable", label: "Airtable", group: "General" },
  ...QUAL_FIELDS.filter((f) => !["name", "last_name", "email"].includes(f.key)).map((f) => ({
    key: `field:${f.key}`,
    label: f.label,
    group: f.group,
  })),
];
export const DEFAULT_QUAL_COLUMNS = QUAL_COLUMNS.filter((c) => c.default).map((c) => c.key);
