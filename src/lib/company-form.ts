import { z } from "zod";
import { isValidPhoneNumber, parsePhoneNumber } from "react-phone-number-input";

export const COMPANY_TYPES = {
  owner: "Owner",
  property_manager: "Property manager",
  brokerage: "Brokerage",
} as const;
export const COMPANY_STATUSES = {
  active: "Active",
  pending: "Pending",
  suspended: "Suspended",
} as const;

// Teléfono: número válido para el país elegido y máximo 10 dígitos (sin el indicativo).
export function phoneDigits(value: string) {
  try {
    return String(parsePhoneNumber(value)?.nationalNumber ?? "").length;
  } catch {
    return value.replace(/\D/g, "").length;
  }
}

const required = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label}.`)
    .min(min, `The ${label} must have at least ${min} characters.`)
    .max(max, `The ${label} can have at most ${max} characters.`);

export const companyForm = z.object({
  id: z.uuid().nullable(),
  name: required("company name", 2, 200),
  type: z.enum(["owner", "property_manager", "brokerage"], "Select the company type."),
  status: z.enum(["pending", "active", "suspended"], "Select the status."),
  ownerId: z.uuid("Select the company owner.").nullable(),
  email: z
    .string()
    .trim()
    .min(1, "Enter the company email.")
    .max(254)
    .pipe(z.email("Enter a valid email.")),
  phone: z
    .string()
    .min(1, "Enter the company phone.")
    .refine((v) => phoneDigits(v) <= 10, "The phone can have at most 10 digits.")
    .refine((v) => isValidPhoneNumber(v), "Enter a valid phone number for the selected country."),
  website: z
    .string()
    .trim()
    .max(300, "The website is too long.")
    .refine(
      (v) => v === "" || /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(v),
      "Enter a valid website (for example: example.com).",
    ),
  address: required("address", 3, 200),
  city: required("city", 2, 100),
  state: required("state", 2, 50).regex(/^[A-Za-z .'-]+$/, "The state can only have letters."),
  zip_code: z
    .string()
    .trim()
    .min(1, "Enter the ZIP code.")
    .regex(/^[A-Za-z0-9 -]{3,10}$/, "Enter a valid ZIP code (3 to 10 letters or numbers)."),
});
export type CompanyForm = z.infer<typeof companyForm>;

export const EMPTY_COMPANY: CompanyForm = {
  id: null,
  name: "",
  type: "owner",
  status: "active",
  ownerId: null,
  email: "",
  phone: "",
  website: "",
  address: "",
  city: "",
  state: "MA",
  zip_code: "",
};
// Al crear, el dueño es obligatorio.
export const companyFormInput = companyForm.refine((v) => v.id !== null || v.ownerId !== null, {
  path: ["ownerId"],
  message: "Select the company owner.",
});
export type CompanyFormErrors = Partial<Record<keyof CompanyForm, string>>;
export function companyFormErrors(value: CompanyForm): CompanyFormErrors {
  const result = companyFormInput.safeParse(value);
  if (result.success) return {};
  const errors: CompanyFormErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0] as keyof CompanyForm;
    errors[key] ??= issue.message;
  }
  return errors;
}
