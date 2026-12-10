import { isValidPhoneNumber } from "libphonenumber-js";
import { formatPhone } from "@/lib/phone";

export type AppFieldType =
  | "heading"
  | "text"
  | "email"
  | "phone"
  | "textarea"
  | "select"
  | "number"
  | "date"
  | "zip"
  | "checkbox"
  | "single_check";

export type AppData = Record<string, unknown>;

export interface AppFieldDef {
  type: AppFieldType;
  label?: string;
  text?: string; // solo heading
  subtext?: string; // solo heading
  required?: boolean;
  options?: string[] | Record<string, string>; // select: string[]; single_check: { valor: etiqueta }
  rows?: number;
  prefix?: "$";
  min?: number;
  maxlength?: number;
  numeric?: boolean; // solo dígitos
  maxToday?: boolean; // la fecha no puede ser futura
  autoToday?: boolean; // por defecto hoy; solo staff puede cambiarla
  placeholder?: string;
  help?: string;
  visible?: (d: AppData) => boolean;
}

export type AppPageKey =
  | "rental_application"
  | "current_address"
  | "previous_addresses"
  | "references"
  | "occupants"
  | "pets"
  | "employment"
  | "questions";

export interface AppPageDef {
  key: AppPageKey;
  number: number;
  icon: string; // Bootstrap icon
  title: string;
  description?: string;
  fields: Record<string, AppFieldDef>;
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const yes = (k: string) => (d: AppData) => str(d[k]) === "Yes";
const truthy = (v: unknown) => v === true || v === "true" || v === 1 || v === "1";
const YES_NO = { Yes: "Yes", No: "No" };

export const APPLICATION_PAGES: Record<AppPageKey, AppPageDef> = {
  rental_application: {
    key: "rental_application",
    number: 1,
    icon: "bi-person-badge",
    title: "Applicant & Contact",
    fields: {
      desired_move_in_heading: { type: "heading", text: "Desired Move-in" },
      applicant_type: {
        type: "single_check",
        label: "I am applying as:",
        required: true,
        options: {
          tenant: "I am applying as a tenant. (I will be living on the property.)",
          guarantor:
            "I am applying as a guarantor/co-signer for another applicant. (I will not be living on the property.)",
        },
      },
      contact_info_heading: {
        type: "heading",
        text: "Your Contact Info",
        subtext: "Please let us know how we can best reach you.",
      },
      legal_first_name: { type: "text", label: "Legal First Name", required: true },
      no_middle_name: { type: "checkbox", label: "I certify I have no middle name" },
      middle_name: {
        type: "text",
        label: "Middle Name",
        required: true,
        visible: (d) => !truthy(d["no_middle_name"]),
      },
      last_name: { type: "text", label: "Last Name", required: true },
      date_of_birth: { type: "date", label: "Date of Birth", required: true, maxToday: true },
      ssn_last_4: {
        type: "text",
        label: "Last 4 digits of your SSN or ITIN (if you do not have one, leave blank)",
        maxlength: 4,
        numeric: true,
      },
      phone_type: {
        type: "select",
        label: "Type phone:",
        required: true,
        options: ["Home", "Mobile", "Office"],
      },
      phone: { type: "phone", label: "Phone Number", required: true },
      add_phone: { type: "checkbox", label: "Add Phone Number (Optional)" },
      phone_2: { type: "phone", label: "Phone Number", visible: (d) => truthy(d["add_phone"]) },
      email: { type: "email", label: "Email Address", required: true },
      how_heard: { type: "text", label: "How did you hear about us?", required: true },
    },
  },

  current_address: {
    key: "current_address",
    number: 2,
    icon: "bi-house-door",
    title: "Current Address",
    description: "Please provide 5 years of residential history.",
    fields: {
      current_address: { type: "text", label: "Address", required: true },
      current_apt: { type: "text", label: "Apt/Unit/Suite" },
      current_city: { type: "text", label: "City", required: true },
      current_state: { type: "text", label: "State", required: true },
      current_zip: { type: "zip", label: "ZIP Code", required: true },
      resided_from: { type: "date", label: "Resided From", required: true, maxToday: true },
      current_rent: { type: "number", prefix: "$", label: "Monthly Rent", required: true, min: 0 },
      landlord_name: { type: "text", label: "Landlord Name", required: true },
      landlord_phone: { type: "phone", label: "Landlord Phone Number" },
      landlord_email: { type: "email", label: "Landlord Email Address" },
      reason_for_leaving: {
        type: "textarea",
        label: "Reason For Leaving",
        required: true,
        rows: 4,
      },
    },
  },

  previous_addresses: {
    key: "previous_addresses",
    number: 3,
    icon: "bi-clock-history",
    title: "Previous Address",
    description: "Required when your current address is less than 5 years old.",
    fields: {
      prev_address: { type: "text", label: "Address", required: true },
      prev_city: { type: "text", label: "City", required: true },
      prev_state: { type: "text", label: "State", required: true },
      prev_zip: { type: "zip", label: "ZIP Code", required: true },
      prev_resided_from: { type: "date", label: "Resided From", required: true, maxToday: true },
      prev_rent: { type: "number", prefix: "$", label: "Monthly Rent", required: true, min: 0 },
      prev_landlord_name: { type: "text", label: "Landlord Name" },
      prev_landlord_phone: { type: "phone", label: "Landlord Phone Number" },
      prev_landlord_email: { type: "email", label: "Landlord Email Address" },
      prev_reason_for_leaving: {
        type: "textarea",
        label: "Reason For Leaving",
        required: true,
        rows: 4,
      },
    },
  },

  references: {
    key: "references",
    number: 4,
    icon: "bi-people",
    title: "References & Emergency Contact",
    fields: {
      ref_name: { type: "text", label: "Personal Reference — Name & Last Name", required: true },
      ref_address: { type: "text", label: "Full Address" },
      ref_relationship: { type: "text", label: "Relationship (No Family Members)", required: true },
      ref_phone: { type: "phone", label: "Reference Phone Number", required: true },
      emergency_name: {
        type: "text",
        label: "Emergency Contact — Name & Last Name",
        required: true,
      },
      emergency_address: { type: "text", label: "Address" },
      emergency_relationship: { type: "text", label: "Relationship", required: true },
      emergency_phone: { type: "phone", label: "Emergency Phone Number", required: true },
    },
  },

  occupants: {
    key: "occupants",
    number: 5,
    icon: "bi-people-fill",
    title: "Co-Applicants & Occupants",
    description:
      "If you are applying with co-applicants, a separate application is required for each.",
    fields: {
      has_co_applicants: {
        type: "single_check",
        label: "I am applying with Co-Applicants",
        required: true,
        options: YES_NO,
      },
      has_adults_over_18: {
        type: "single_check",
        label: "I will have additional occupants living with me OVER 18 years old NOT working",
        required: true,
        options: YES_NO,
      },
      over_18_names: {
        type: "text",
        label: "Name/Names",
        required: true,
        visible: yes("has_adults_over_18"),
      },
      over_18_relationship: {
        type: "text",
        label: "Relationship",
        required: true,
        visible: yes("has_adults_over_18"),
      },
      has_minors_under_18: {
        type: "single_check",
        label: "I will have additional occupants living with me UNDER 18 years old",
        required: true,
        options: YES_NO,
      },
      under_18_names_age: {
        type: "text",
        label: "Name/Names & Age",
        required: true,
        visible: yes("has_minors_under_18"),
      },
      under_18_dob: {
        type: "date",
        label: "Date of Birth",
        required: true,
        maxToday: true,
        visible: yes("has_minors_under_18"),
      },
      under_18_relationship: {
        type: "text",
        label: "Relationship",
        required: true,
        visible: yes("has_minors_under_18"),
      },
    },
  },

  pets: {
    key: "pets",
    number: 6,
    icon: "bi-heart",
    title: "Pets",
    fields: {
      has_pets: { type: "single_check", label: "I have pets", required: true, options: YES_NO },
      pet_name: { type: "text", label: "Pet's Name", required: true, visible: yes("has_pets") },
      pet_type: { type: "text", label: "Type/Breed", required: true, visible: yes("has_pets") },
      pet_weight: {
        type: "number",
        label: "Weight (lbs)",
        required: true,
        min: 0,
        visible: yes("has_pets"),
      },
      pet_age: { type: "text", label: "Age", required: true, visible: yes("has_pets") },
    },
  },

  employment: {
    key: "employment",
    number: 7,
    icon: "bi-briefcase",
    title: "Employment & Income",
    fields: {
      employer_name: { type: "text", label: "Employer Name", required: true },
      employer_address: { type: "text", label: "Address", required: true },
      employer_city: { type: "text", label: "City", required: true },
      employer_state: { type: "text", label: "State", required: true },
      employer_zip: { type: "zip", label: "ZIP Code", required: true },
      employer_phone: { type: "phone", label: "Employer Phone Number", required: true },
      monthly_salary: {
        type: "number",
        prefix: "$",
        label: "Monthly Salary",
        required: true,
        min: 0,
      },
      position_held: { type: "text", label: "Position Held", required: true },
      years_worked: {
        type: "select",
        label: "Years Worked",
        required: true,
        options: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "+10"],
      },
      supervisor_name: { type: "text", label: "Supervisor Name", required: true },
      supervisor_phone: { type: "phone", label: "Supervisor Phone Number", required: true },
      supervisor_email: { type: "email", label: "Supervisor Email Address" },
      additional_income: {
        type: "number",
        prefix: "$",
        label: "Additional Monthly Income",
        min: 0,
      },
      additional_income_source: { type: "text", label: "Source" },
    },
  },

  questions: {
    key: "questions",
    number: 8,
    icon: "bi-clipboard-check",
    title: "Background & Signature",
    fields: {
      had_felony: {
        type: "single_check",
        label: "Have you ever been convicted of a felony?",
        required: true,
        options: YES_NO,
      },
      felony_explanation: {
        type: "textarea",
        label: "Please explain:",
        required: true,
        rows: 3,
        visible: yes("had_felony"),
      },
      had_housing_court: {
        type: "single_check",
        label: "Have you ever been in housing court?",
        required: true,
        options: YES_NO,
      },
      housing_court_explanation: {
        type: "textarea",
        label: "Please explain:",
        required: true,
        rows: 3,
        visible: yes("had_housing_court"),
      },
      had_eviction_suit: {
        type: "single_check",
        label: "Have you ever been sued for eviction?",
        required: true,
        options: YES_NO,
      },
      eviction_suit_explanation: {
        type: "textarea",
        label: "Please explain:",
        required: true,
        rows: 3,
        visible: yes("had_eviction_suit"),
      },
      had_bills_suit: {
        type: "single_check",
        label: "Have you ever been sued for bills?",
        required: true,
        options: YES_NO,
      },
      bills_suit_explanation: {
        type: "textarea",
        label: "Please explain:",
        required: true,
        rows: 3,
        visible: yes("had_bills_suit"),
      },
      signature: {
        type: "text",
        label:
          "By typing your name below, you certify that the information provided is true and complete. — Signature",
        required: true,
      },
      signature_date: { type: "date", label: "Date", required: true, autoToday: true },
    },
  },
};

export const APPLICATION_PATH: AppPageKey[] = [
  "rental_application",
  "current_address",
  "previous_addresses",
  "references",
  "occupants",
  "pets",
  "employment",
  "questions",
];

// "Previous Address" solo aparece si vive en la dirección actual hace menos de 5 años
export function showPreviousAddresses(d: AppData, todayISO: string): boolean {
  const rf = str(d["resided_from"]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rf)) return false;
  const [y = 0, m = 1, day = 1] = todayISO.split("-").map(Number);
  const cutoff = `${String(y - 5).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return rf > cutoff;
}

export const activeAppPath = (d: AppData, todayISO: string): AppPageKey[] =>
  APPLICATION_PATH.filter((k) => k !== "previous_addresses" || showPreviousAddresses(d, todayISO));

export const isAppFieldVisible = (f: AppFieldDef, d: AppData) => (f.visible ? f.visible(d) : true);

export const optionEntries = (f: AppFieldDef): [string, string][] =>
  Array.isArray(f.options)
    ? f.options.map((o): [string, string] => [o, o])
    : Object.entries(f.options ?? {});

const isEmpty = (v: unknown) =>
  v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

export function validateAppField(
  key: string,
  f: AppFieldDef,
  d: AppData,
  todayISO: string,
): string | null {
  if (f.type === "heading" || f.type === "checkbox") return null;
  const v = d[key];
  const label = f.label ?? key;
  if (f.required && isEmpty(v)) return `${label} is required.`;
  if (isEmpty(v)) return null;
  const s = str(v);
  switch (f.type) {
    case "email":
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return "Please enter a valid email address.";
      break;
    case "phone":
      if (!isValidPhoneNumber(s)) return "Please enter a valid phone number.";
      break;
    case "zip":
      if (!/^\d{5}$/.test(s)) return "ZIP code must be exactly 5 digits.";
      break;
    case "number": {
      const n = Number(v);
      if (Number.isNaN(n)) return "Please enter a valid number.";
      if (f.min !== undefined && n < f.min) return `Minimum value is ${f.min}.`;
      break;
    }
    case "date":
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "Please select a valid date.";
      if (f.maxToday && s > todayISO) return "The date cannot be in the future.";
      break;
    case "select":
    case "single_check":
      if (!optionEntries(f).some(([val]) => val === s)) return "Please select a valid option.";
      break;
    default:
      if (f.numeric && !/^\d*$/.test(s)) return "Only numbers are allowed.";
      if (f.maxlength && s.length > f.maxlength) return `Maximum ${f.maxlength} characters.`;
  }
  return null;
}

export function validateAppPage(
  page: AppPageKey,
  d: AppData,
  todayISO: string,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const [key, f] of Object.entries(APPLICATION_PAGES[page].fields)) {
    if (!isAppFieldVisible(f, d)) continue;
    const err = validateAppField(key, f, d, todayISO);
    if (err) errors[key] = err;
  }
  return errors;
}

export function validateApplication(d: AppData, todayISO: string): Record<string, string> {
  return activeAppPath(d, todayISO).reduce(
    (acc, p) => ({ ...acc, ...validateAppPage(p, d, todayISO) }),
    {} as Record<string, string>,
  );
}

// Solo campos de secciones activas y visibles, con el tipo correcto
export function cleanApplicationData(d: AppData, todayISO: string): AppData {
  const out: AppData = {};
  for (const page of activeAppPath(d, todayISO)) {
    for (const [key, f] of Object.entries(APPLICATION_PAGES[page].fields)) {
      if (f.type === "heading" || !isAppFieldVisible(f, d)) continue;
      const v = d[key];
      if (f.type === "checkbox") {
        out[key] = truthy(v);
        continue;
      }
      if (f.type === "number") {
        if (!isEmpty(v) && !Number.isNaN(Number(v))) out[key] = Number(v);
        continue;
      }
      if (!isEmpty(v)) out[key] = typeof v === "string" ? v.trim() : v;
    }
  }
  return out;
}

export const applicationFullName = (d: AppData) =>
  `${str(d["legal_first_name"])} ${str(d["last_name"])}`.trim();

// Busca la definición de un campo en cualquier sección
export function findAppField(key: string): AppFieldDef | undefined {
  for (const page of Object.values(APPLICATION_PAGES))
    if (page.fields[key]) return page.fields[key];
  return undefined;
}

// Texto para mostrar un valor guardado (detalle y PDF)
export function displayAppValue(f: AppFieldDef, v: unknown): string {
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (f.type === "phone") return formatPhone(str(v), "");
  if (f.type === "single_check" || f.type === "select") {
    const hit = optionEntries(f).find(([val]) => val === str(v));
    return hit ? hit[1] : str(v);
  }
  if (f.type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(str(v))) {
    const [y, m, d] = str(v).split("-");
    return `${m}/${d}/${y}`;
  }
  if (f.type === "number" && f.prefix === "$") {
    return `$${Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return str(v);
}
