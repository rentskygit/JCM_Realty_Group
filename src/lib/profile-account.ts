import { z } from "zod";
import { profileSchema, emailSchema } from "@/lib/auth-validation";
export const personalInformationSchema = profileSchema.extend(emailSchema.shape);
export const currentPasswordSchema = z.object({
  current: z.string().min(1, "Current password is required").max(128),
});
export function accountEmailError(error: { code?: string | undefined; message: string }) {
  return error.code === "email_exists" ||
    error.code === "user_already_exists" ||
    /already.*(registered|use|exists)/i.test(error.message)
    ? "This email is already in use."
    : "Could not update your email. Please try again.";
}
