import { isValidPhoneNumber } from "libphonenumber-js";

export type FieldType =
  | "text"
  | "email"
  | "phone"
  | "textarea"
  | "select"
  | "multiselect"
  | "checkbox"
  | "date"
  | "number";

export type QualData = Record<string, unknown>;

export interface FieldDef {
  type: FieldType;
  label: string;
  required?: boolean;
  options?: string[];
  help?: string;
  rows?: number;
  prefix?: "$";
  min?: number;
  step?: number;
  minToday?: boolean;
  visible?: (d: QualData) => boolean;
}

export type PageKey =
  | "contact"
  | "housing"
  | "household"
  | "employment"
  | "background"
  | "voucher"
  | "showing";

export interface PageDef {
  key: PageKey;
  title: string;
  subtitle?: string;
  description?: string;
  fields: Record<string, FieldDef>;
}

// ---------- helpers ----------
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const int = (v: unknown) => {
  const n = parseInt(str(v), 10);
  return Number.isNaN(n) ? 0 : n;
};
export const hasVoucher = (d: QualData) =>
  d["has_voucher"] === true ||
  d["has_voucher"] === "true" ||
  d["has_voucher"] === 1 ||
  d["has_voucher"] === "1";

const YES_NO = ["Yes", "No"];
const COUNT_1_10 = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "+10"];
const BEDROOMS = ["0 / Studio", "1", "2", "3", "4", "+5"];
const CREDIT = [
  "No Credit History",
  "Below 550",
  "550–599",
  "600–649",
  "650–699",
  "700–749",
  "750+",
];

// Franjas de 30 minutos (como en Tally), de "8:00am / 8:30am" a "8:00pm / 8:30pm"
function clock(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = String(minutes % 60).padStart(2, "0");
  return `${h % 12 || 12}:${m}${h >= 12 ? "pm" : "am"}`;
}
export const SHOWING_TIMES = Array.from({ length: 25 }, (_, i) => {
  const start = 8 * 60 + i * 30;
  return `${clock(start)} / ${clock(start + 30)}`;
});
// Horas antiguas ("9:00 AM") y textos de Tally/Airtable ("2:00pm /2:30pm") → franja actual
export function normalizeShowingTime(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const old = value.trim().match(/^(\d{1,2}):00\s*(AM|PM)$/i);
  if (old) {
    let h = Number(old[1]) % 12;
    if (old[2]!.toUpperCase() === "PM") h += 12;
    const start = h * 60;
    return `${clock(start)} / ${clock(start + 30)}`;
  }
  const slot = value.trim().match(/^(\d{1,2}:\d{2})\s*([ap]m)\s*\/\s*(\d{1,2}:\d{2})\s*([ap]m)$/i);
  if (slot) return `${slot[1]}${slot[2]!.toLowerCase()} / ${slot[3]}${slot[4]!.toLowerCase()}`;
  return value;
}

export const MA_CITIES = [
  "Boston",
  "Cambridge",
  "Somerville",
  "Brookline",
  "Newton",
  "Quincy",
  "Chelsea",
  "Everett",
  "Revere",
  "Malden",
  "Medford",
  "Arlington",
  "Waltham",
  "Watertown",
  "Belmont",
  "Lexington",
  "Woburn",
  "Burlington",
  "Lynn",
  "Salem",
  "Peabody",
  "Beverly",
  "Danvers",
  "Methuen",
  "Lawrence",
  "Lowell",
  "Haverhill",
  "Framingham",
  "Natick",
  "Wellesley",
  "Needham",
  "Dedham",
  "Norwood",
  "Brockton",
  "Randolph",
  "Braintree",
  "Weymouth",
  "Worcester",
  "Springfield",
  "Holyoke",
  "Fall River",
  "New Bedford",
  "Other",
];

export const VOUCHER_TYPES = [
  "Section 8 (S8) Voucher / Housing Choice Voucher (HCV)",
  "MRVP — Massachusetts Rental Voucher Program",
  "Project-Based Voucher (PBV) / Project-Based Section 8",
  "Emergency Housing Voucher (EHV)",
  "Mainstream Voucher",
  "HUD-VASH (Veterans Affairs Supportive Housing)",
  "AHVP — Alternative Housing Voucher Program",
  "RAP — Rental Assistance Program",
  "DMH Rental Subsidy Program",
  "DDS Rental Assistance / Housing Support",
  "HomeBASE",
  "RAFT — Residential Assistance for Families in Transition",
  "Continuum of Care (CoC) Rental Assistance",
  "Rapid Re-Housing (RRH)",
  "ESG Rental Assistance (Emergency Solutions Grant)",
  "Local Housing Authority (LHA) Voucher",
  "Other",
];

export const HOUSING_AUTHORITIES = [
  "Metro Housing Boston",
  "Boston Housing Authority (BHA)",
  "Cambridge Housing Authority (CHA)",
  "Chelsea Housing Authority",
  "Everett Housing Authority",
  "Lynn Housing Authority & Neighborhood Development (LHAND)",
  "Revere Housing Authority",
  "Somerville Housing Authority",
  "Malden Housing Authority",
  "Medford Housing Authority",
  "Quincy Housing Authority",
  "Waltham Housing Authority",
  "Newton Housing Authority",
  "Peabody Housing Authority",
  "Salem Housing Authority",
  "Framingham Housing Authority",
  "Brockton Housing Authority",
  "Lowell Housing Authority",
  "Lawrence Housing Authority",
  "Haverhill Housing Authority",
  "Worcester Housing Authority",
  "Springfield Housing Authority",
  "Holyoke Housing Authority",
  "Fall River Housing Authority",
  "New Bedford Housing Authority",
  "Taunton Housing Authority",
  "Plymouth Housing Authority",
  "Barnstable Housing Authority",
  "Other Massachusetts Housing Authority",
];

const VOUCHER_HOUSEHOLD = ["1", "2", "3", "4", "+5"];
const peopleIsOne = (d: QualData) => str(d["people_count"]) === "1";
// Camino voucher: mismas reglas que el estándar, con las personas del voucher
const voucherPeopleIsOne = (d: QualData) => str(d["voucher_household_size"]) === "1";
const voucherAllAdults = (d: QualData) => {
  const size = str(d["voucher_household_size"]);
  const ac = int(d["voucher_adults_count"]);
  return !size.startsWith("+") && ac > 0 && ac === int(size);
};
const allAdults = (d: QualData) => {
  const ac = int(d["adults_count"]);
  return ac > 0 && ac === int(d["people_count"]);
};

// ---------- páginas ----------
export const QUALIFICATION_PAGES: Record<PageKey, PageDef> = {
  contact: {
    key: "contact",
    title: "Contact Information",
    description:
      "This form is made in order to obtain the necessary information to schedule a showing in the places available by JCM Realty Group.",
    fields: {
      name: { type: "text", label: "What is your name?", required: true },
      last_name: { type: "text", label: "Last name?", required: true },
      phone: { type: "phone", label: "Enter your phone number", required: true },
      email: { type: "email", label: "Enter your email address", required: true },
      cities: {
        type: "multiselect",
        label: "Which cities are you looking for an apartment in? (Please write all that apply.)",
        required: true,
        options: MA_CITIES,
      },
      has_voucher: {
        type: "checkbox",
        label: "I have a housing voucher",
        help: "The reason for this question is that the income requirements are different.",
      },
      has_raft: { type: "checkbox", label: "I have Raft" },
      has_homebase: { type: "checkbox", label: "I have HomeBase" },
      voucher_type: {
        type: "select",
        label: "What type of voucher do you have?",
        required: true,
        options: VOUCHER_TYPES,
        visible: (d) => hasVoucher(d),
      },
      voucher_type_other: {
        type: "textarea",
        label: "Explain:",
        rows: 3,
        visible: (d) => hasVoucher(d) && str(d["voucher_type"]) === "Other",
      },
    },
  },

  housing: {
    key: "housing",
    title: "Housing Needs & Preferences",
    fields: {
      bedrooms: {
        type: "select",
        label: "How many bedrooms do you need?",
        required: true,
        options: BEDROOMS,
      },
      rent_budget: {
        type: "select",
        label: "What is your maximum monthly rent budget?",
        required: true,
        options: ["Under $1,000", "$1,000 to $2,000", "$2,000 to $2,500", "Over $3,000"],
      },
      move_in_date: {
        type: "date",
        label: "When are you looking to move in?",
        required: true,
        minToday: true,
      },
      move_reason: { type: "textarea", label: "Why are you moving?", required: true, rows: 4 },
      parking_importance: {
        type: "select",
        label: "Is parking important?",
        required: true,
        options: [
          "Yes",
          "No",
          "Yes, but street parking is acceptable.",
          "Yes, but it's not a deal breaker if it doesn't have one.",
        ],
      },
      laundry_importance: {
        type: "select",
        label: "Is laundry important?",
        required: true,
        options: ["Yes", "No", "Yes, but it's not a deal breaker if it doesn't have one."],
      },
      preferred_floor: {
        type: "select",
        label: "Do you have a preferred floor?",
        required: true,
        options: [
          "No Preference",
          "1st Floor",
          "2nd Floor",
          "3rd Floor",
          "3rd Floor or Higher",
          "1st or 2nd Floor (No Higher Than 3rd Floor)",
        ],
      },
      pet_type: {
        type: "select",
        label: "Do you have any pets?",
        required: true,
        options: ["I don't have", "Cat", "Dog", "Cat & Dog", "Other"],
      },
      pet_type_other: {
        type: "text",
        label: "What type of pet do you have?",
        required: true,
        visible: (d) => str(d["pet_type"]) === "Other",
      },
    },
  },

  household: {
    key: "household",
    title: "Household Information",
    fields: {
      people_count: {
        type: "select",
        label: "How many people will be living in the apartment?",
        required: true,
        options: COUNT_1_10,
      },
      adults_count: {
        type: "select",
        label: "How many adults (18 or older)?",
        required: true,
        options: COUNT_1_10,
        visible: (d) => !peopleIsOne(d),
      },
      minors_count: {
        type: "select",
        label: "How many minors (under 18)?",
        required: true,
        options: COUNT_1_10,
        visible: (d) => !peopleIsOne(d) && !allAdults(d),
      },
      minors_ages: {
        type: "text",
        label: "Please provide the ages of all minors under 18.",
        required: true,
        help: "Separated by comma (e.g. 3, 7, 12)",
        visible: (d) => !peopleIsOne(d) && !allAdults(d) && str(d["minors_count"]) !== "",
      },
    },
  },

  employment: {
    key: "employment",
    title: "Employment & Income",
    fields: {
      all_adults_employed: {
        type: "select",
        label: "Are you and all other adults in the household currently employed?",
        required: true,
        options: YES_NO,
      },
      employed_count: {
        type: "select",
        label: "How many adults are currently employed?",
        required: true,
        options: COUNT_1_10,
        visible: (d) => str(d["all_adults_employed"]) === "No",
      },
      monthly_income: {
        type: "number",
        label: "What is the total monthly household income?",
        required: true,
        prefix: "$",
        min: 0,
        step: 50,
      },
      income_verification: {
        type: "multiselect",
        label: "How can each working adult verify their income?",
        required: true,
        options: [
          "Direct Deposit",
          "Paystubs",
          "Company or Personal Check",
          "Bank Statement",
          "Cash",
          "Other",
        ],
      },
      income_other_explanation: {
        type: "text",
        label: "Please explain:",
        required: true,
        visible: (d) =>
          Array.isArray(d["income_verification"]) && d["income_verification"].includes("Other"),
      },
    },
  },

  background: {
    key: "background",
    title: "Credit, Rental History & Background Information",
    fields: {
      credit_score: {
        type: "select",
        label: "Please enter your credit score.",
        required: true,
        options: CREDIT,
      },
      ssn_itin_status: {
        type: "select",
        label:
          "Do you have a Social Security Number (SSN) or an Individual Taxpayer Identification Number (ITIN)?",
        required: true,
        options: [
          "Yes, I have an SSN",
          "Yes, I have an ITIN",
          "No, I have neither",
          "I am an international student",
        ],
        visible: (d) => str(d["credit_score"]) === "No Credit History",
      },
      can_provide_references: {
        type: "select",
        label: "Can you provide landlord references?",
        required: true,
        options: YES_NO,
      },
      references_explanation: {
        type: "textarea",
        label: "If not, please explain why.",
        required: true,
        rows: 3,
        visible: (d) => str(d["can_provide_references"]) === "No",
      },
      had_eviction: {
        type: "select",
        label: "Have you ever had an eviction?",
        required: true,
        options: YES_NO,
      },
      eviction_explanation: {
        type: "textarea",
        label: "If yes, please explain",
        required: true,
        rows: 3,
        visible: (d) => str(d["had_eviction"]) === "Yes",
      },
      housing_court_history: {
        type: "select",
        label: "Do you have any Housing Court history?",
        required: true,
        options: YES_NO,
      },
      housing_court_explanation: {
        type: "textarea",
        label: "If yes, please explain",
        required: true,
        rows: 3,
        visible: (d) => str(d["housing_court_history"]) === "Yes",
      },
      outstanding_debts: {
        type: "select",
        label: "Do you have any outstanding debts, accounts in collections, or unpaid bills?",
        required: true,
        options: YES_NO,
      },
      outstanding_debts_explanation: {
        type: "textarea",
        label: "If yes, please explain",
        required: true,
        rows: 3,
        visible: (d) => str(d["outstanding_debts"]) === "Yes",
      },
      felony_convictions: {
        type: "select",
        label: "Do you have any felony convictions?",
        required: true,
        options: YES_NO,
      },
      felony_explanation: {
        type: "textarea",
        label: "If yes, please explain",
        required: true,
        rows: 3,
        visible: (d) => str(d["felony_convictions"]) === "Yes",
      },
      background_notes: { type: "textarea", label: "Notes", rows: 3 },
    },
  },

  voucher: {
    key: "voucher",
    title: "Voucher Section",
    subtitle: "A. Current Situation & Housing Needs",
    fields: {
      voucher_bedrooms: {
        type: "select",
        label: "How many bedrooms is your voucher approved for? (Voucher Size)",
        required: true,
        options: BEDROOMS,
      },
      landlord_knows: {
        type: "select",
        label: "Does your current landlord know that you are planning to move?",
        required: true,
        options: YES_NO,
      },
      given_30day_notice: {
        type: "select",
        label: "Have you already given your landlord a 30-day notice to vacate?",
        required: true,
        options: YES_NO,
      },
      current_lease_expired: {
        type: "select",
        label: "Has your current lease already expired?",
        required: true,
        options: YES_NO,
      },
      voucher_move_reason: {
        type: "textarea",
        label: "Why are you moving?",
        required: true,
        rows: 4,
      },
      voucher_household_size: {
        type: "select",
        label: "How many people are included in your voucher household?",
        required: true,
        options: VOUCHER_HOUSEHOLD,
      },
      all_members_on_voucher: {
        type: "select",
        label: "Are all household members listed on the voucher?",
        required: true,
        options: YES_NO,
      },
      members_explanation: {
        type: "textarea",
        label: "If no, please explain:",
        required: true,
        rows: 3,
        visible: (d) => str(d["all_members_on_voucher"]) === "No",
      },
      voucher_adults_count: {
        type: "select",
        label: "How many adults (18 or older)?",
        required: true,
        options: COUNT_1_10,
        visible: (d) => !voucherPeopleIsOne(d),
      },
      voucher_minors_count: {
        type: "select",
        label: "How many minors (under 18)?",
        required: true,
        options: COUNT_1_10,
        visible: (d) => !voucherPeopleIsOne(d) && !voucherAllAdults(d),
      },
      voucher_minors_ages: {
        type: "text",
        label: "Please provide the ages of all minors under 18.",
        required: true,
        visible: (d) =>
          !voucherPeopleIsOne(d) && !voucherAllAdults(d) && str(d["voucher_minors_count"]) !== "",
      },
      head_of_household_working: {
        type: "select",
        label: "Is the head of household (voucher holder) currently working?",
        required: true,
        options: YES_NO,
      },
      voucher_credit_score: {
        type: "select",
        label: "Enter the credit score of the voucher head of household.",
        required: true,
        options: CREDIT,
      },
      housing_authority: {
        type: "select",
        label: "Which Housing Authority / Agency issued your voucher?",
        required: true,
        options: HOUSING_AUTHORITIES,
      },
      authority_other_explanation: {
        type: "textarea",
        label: "If other, please specify:",
        required: true,
        rows: 3,
        visible: (d) => str(d["housing_authority"]) === "Other Massachusetts Housing Authority",
      },
      voucher_had_eviction: {
        type: "select",
        label: "Have you ever had an eviction?",
        required: true,
        options: YES_NO,
      },
      voucher_eviction_explanation: {
        type: "textarea",
        label: "If yes, please explain",
        required: true,
        rows: 3,
        visible: (d) => str(d["voucher_had_eviction"]) === "Yes",
      },
      voucher_housing_court_history: {
        type: "select",
        label: "Do you have any Housing Court history?",
        required: true,
        options: YES_NO,
      },
      voucher_housing_court_explanation: {
        type: "textarea",
        label: "If yes, please explain",
        required: true,
        rows: 3,
        visible: (d) => str(d["voucher_housing_court_history"]) === "Yes",
      },
      voucher_outstanding_debts: {
        type: "select",
        label: "Do you have any outstanding debts, accounts in collections, or unpaid bills?",
        required: true,
        options: YES_NO,
      },
      voucher_outstanding_debts_explanation: {
        type: "textarea",
        label: "If yes, please explain",
        required: true,
        rows: 3,
        visible: (d) => str(d["voucher_outstanding_debts"]) === "Yes",
      },
      voucher_felony_convictions: {
        type: "select",
        label: "Do you have any felony convictions?",
        required: true,
        options: YES_NO,
      },
      voucher_felony_explanation: {
        type: "textarea",
        label: "If yes, please explain",
        required: true,
        rows: 3,
        visible: (d) => str(d["voucher_felony_convictions"]) === "Yes",
      },
      voucher_notes: { type: "textarea", label: "Notes", rows: 3 },
    },
  },

  showing: {
    key: "showing",
    title: "Showing Availability",
    fields: {
      available_days: {
        type: "multiselect",
        label:
          "What days are you available for apartment showings? (Please select all that apply.)",
        required: true,
        options: [
          "Flexible / Any day",
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
          "Sunday",
        ],
      },
      available_time: {
        type: "select",
        label: "What time are you available to view apartments?",
        required: true,
        options: ["Morning", "Afternoon", "Evening", "I am flexible and available at any time"],
      },
      schedule_now: {
        type: "select",
        label: "Would you like to schedule a showing now?",
        required: true,
        options: YES_NO,
      },
      showing_date: {
        type: "date",
        label: "Select the day of your showing:",
        required: true,
        minToday: true,
        visible: (d) => str(d["schedule_now"]) === "Yes",
      },
      showing_time: {
        type: "select",
        label: "Select the time available for the showing:",
        required: true,
        options: SHOWING_TIMES,
        visible: (d) => str(d["schedule_now"]) === "Yes",
      },
    },
  },
};

export const STANDARD_PATH: PageKey[] = [
  "contact",
  "housing",
  "household",
  "employment",
  "background",
  "showing",
];
export const VOUCHER_PATH: PageKey[] = ["contact", "voucher", "showing"];

export const activePath = (d: QualData): PageKey[] =>
  hasVoucher(d) ? VOUCHER_PATH : STANDARD_PATH;

export const isFieldVisible = (field: FieldDef, d: QualData) =>
  field.visible ? field.visible(d) : true;

// Opciones que dependen de otras respuestas
export function filteredOptions(key: string, field: FieldDef, d: QualData): string[] {
  let opts = [...(field.options ?? [])];
  const pc = parseInt(str(d["people_count"]), 10);
  if ((key === "adults_count" || key === "minors_count" || key === "employed_count") && pc > 0) {
    opts = opts.filter((o) => Number.isNaN(parseInt(o, 10)) || parseInt(o, 10) <= pc);
  }
  const vs = str(d["voucher_household_size"]);
  const vc = vs.startsWith("+") ? NaN : parseInt(vs, 10);
  if ((key === "voucher_adults_count" || key === "voucher_minors_count") && vc > 0) {
    opts = opts.filter((o) => Number.isNaN(parseInt(o, 10)) || parseInt(o, 10) <= vc);
  }
  if (key === "voucher_minors_count") {
    const ac = parseInt(str(d["voucher_adults_count"]), 10);
    if (!Number.isNaN(ac) && vc >= ac)
      opts = opts.filter((o) => Number.isNaN(parseInt(o, 10)) || parseInt(o, 10) <= vc - ac);
  }
  if (key === "minors_count") {
    const ac = parseInt(str(d["adults_count"]), 10);
    if (!Number.isNaN(ac) && !Number.isNaN(pc) && pc >= ac) {
      opts = opts.filter((o) => Number.isNaN(parseInt(o, 10)) || parseInt(o, 10) <= pc - ac);
    }
  }
  return opts;
}

const isEmpty = (v: unknown) =>
  v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

// todayISO: fecha "YYYY-MM-DD" contra la que se validan las fechas con minToday
export function validateField(
  key: string,
  field: FieldDef,
  d: QualData,
  todayISO: string,
): string | null {
  const v = d[key];
  if (field.type === "checkbox") return null;
  if (field.required && isEmpty(v)) return `${field.label} is required.`;
  if (isEmpty(v)) return null;
  switch (field.type) {
    case "email":
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(v))) return "Please enter a valid email address.";
      break;
    case "phone":
      if (!isValidPhoneNumber(str(v)))
        return "Please enter a valid phone number for the selected country.";
      break;
    case "number": {
      const n = Number(v);
      if (Number.isNaN(n)) return "Please enter a valid number.";
      if (field.min !== undefined && n < field.min) return `Minimum value is ${field.min}.`;
      break;
    }
    case "date":
      if (!/^\d{4}-\d{2}-\d{2}$/.test(str(v))) return "Please select a valid date.";
      if (field.minToday && str(v) < todayISO) return "The date must be today or later.";
      break;
    case "select":
      if (field.options && !field.options.includes(str(v))) return "Please select a valid option.";
      break;
    case "multiselect":
      if (!Array.isArray(v) || v.some((x) => !field.options?.includes(String(x))))
        return "Please select valid options.";
      break;
  }
  return null;
}

export function validatePage(
  pageKey: PageKey,
  d: QualData,
  todayISO: string,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const [key, field] of Object.entries(QUALIFICATION_PAGES[pageKey].fields)) {
    if (!isFieldVisible(field, d)) continue;
    const err = validateField(key, field, d, todayISO);
    if (err) errors[key] = err;
  }
  return errors;
}

export function validateAll(d: QualData, todayISO: string): Record<string, string> {
  return activePath(d).reduce(
    (acc, p) => ({ ...acc, ...validatePage(p, d, todayISO) }),
    {} as Record<string, string>,
  );
}

// Deja solo los campos de la ruta activa que están visibles, con el tipo correcto.
export function cleanQualificationData(d: QualData): QualData {
  const out: QualData = {};
  for (const pageKey of activePath(d)) {
    for (const [key, field] of Object.entries(QUALIFICATION_PAGES[pageKey].fields)) {
      if (!isFieldVisible(field, d)) continue;
      const v = d[key];
      if (field.type === "checkbox") {
        out[key] = hasVoucher({ has_voucher: v });
        continue;
      }
      if (field.type === "multiselect") {
        if (Array.isArray(v) && v.length) out[key] = v.map(String);
        continue;
      }
      if (field.type === "number") {
        if (!isEmpty(v) && !Number.isNaN(Number(v))) out[key] = Number(v);
        continue;
      }
      if (!isEmpty(v)) out[key] = typeof v === "string" ? v.trim() : v;
    }
  }
  return out;
}

export const qualificationFullName = (d: QualData) =>
  `${str(d["name"])} ${str(d["last_name"])}`.trim();

// Busca la definición de un campo en cualquier página
export function findField(key: string): FieldDef | undefined {
  for (const page of Object.values(QUALIFICATION_PAGES))
    if (page.fields[key]) return page.fields[key];
  return undefined;
}

// Datos guardados con versiones anteriores del formulario → formato actual
// (personas del voucher como número, horas de showing antiguas).
export function upgradeQualificationData(d: QualData): QualData {
  const out: QualData = { ...d };
  const size = out["voucher_household_size"];
  if (typeof size === "number" || (typeof size === "string" && /^\d+$/.test(size.trim()))) {
    const n = Number(size);
    if (n >= 1) out["voucher_household_size"] = n >= 5 ? "+5" : String(n);
  }
  if (out["showing_time"] != null) out["showing_time"] = normalizeShowingTime(out["showing_time"]);
  return out;
}
