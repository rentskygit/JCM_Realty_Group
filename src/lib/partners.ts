import { z } from "zod";
import { isValidPhoneNumber } from "react-phone-number-input";
import { phoneDigits } from "@/lib/company-form";

// Solicitud pública de una compañía que quiere trabajar con JCM (página /partners).
export const PARTNER_TYPES = {
  owner: "Property owner",
  property_manager: "Property manager",
  brokerage: "Brokerage",
} as const;
export const INQUIRY_STATUSES = {
  new: "New",
  contacted: "Contacted",
  converted: "Company created",
  dismissed: "Dismissed",
} as const;
export const JCM_PARTNER_EMAIL = "tech@jcmrealtygroup.com";

const text = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(1, `Enter ${label}.`)
    .min(min, `Enter at least ${min} characters.`)
    .max(max, `Use at most ${max} characters.`);

export const partnerInquiry = z.object({
  company_name: text("your company name", 2, 200),
  contact_name: text("your name", 2, 120),
  email: z
    .string()
    .trim()
    .min(1, "Enter your email.")
    .max(254)
    .pipe(z.email("Enter a valid email.")),
  phone: z
    .string()
    .min(1, "Enter your phone number.")
    .refine((v) => phoneDigits(v) <= 10, "The phone can have at most 10 digits.")
    .refine((v) => isValidPhoneNumber(v), "Enter a valid phone number for the selected country."),
  company_type: z.enum(["owner", "property_manager", "brokerage"], "Select what describes you."),
  units: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 100000),
      "Enter a number from 1 to 100,000.",
    ),
  cities: z.string().trim().max(300, "Use at most 300 characters."),
  message: z.string().trim().max(2000, "Use at most 2000 characters."),
  // Campo trampa para bots: las personas no lo ven y debe quedar vacío.
  website: z.string().max(0).optional(),
});
export type PartnerInquiry = z.infer<typeof partnerInquiry>;
export type PartnerInquiryErrors = Partial<Record<keyof PartnerInquiry, string>>;
export function partnerInquiryErrors(value: PartnerInquiry): PartnerInquiryErrors {
  const result = partnerInquiry.safeParse(value);
  if (result.success) return {};
  const errors: PartnerInquiryErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0] as keyof PartnerInquiry;
    errors[key] ??= issue.message;
  }
  return errors;
}
