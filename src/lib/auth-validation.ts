import { z } from "zod";
import { isValidPhoneNumber } from "react-phone-number-input";

export const profileSchema = z.object({
  name: z.string().trim().min(1, "Full name is required").max(100),
  phone: z.string().refine(isValidPhoneNumber, "Enter a valid phone number"),
});
export const emailSchema = z.object({ email: z.email("Enter a valid email").max(255) });
export const loginSchema = emailSchema.extend({ password: z.string().min(1, "Password is required") });
// Login con email o con teléfono (cuentas creadas por el equipo de JCM sin email).
export const loginIdentifierSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Enter your email or phone number")
    .max(255)
    .refine(
      (v) => (v.includes("@") ? z.email().safeParse(v).success : v.replace(/\D/g, "").length >= 10),
      "Enter a valid email or phone number",
    ),
  password: z.string().min(1, "Password is required"),
});
export const passwordSchema = z.object({
  password: z.string().min(8, "Password must have at least 8 characters").max(128),
  confirm: z.string(),
}).refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords must match" });
export const registerSchema = profileSchema.extend(emailSchema.shape).extend(passwordSchema.shape)
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords must match" });