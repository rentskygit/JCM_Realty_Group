import { z } from "zod";
import { profileSchema } from "@/lib/auth-validation";
export const roleInput = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9_]+$/)
    .max(100),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(2000),
  active: z.boolean(),
  modules: z.array(z.string()).max(100),
  create: z.boolean(),
});
export const userInput = profileSchema
  .extend({
    id: z.string().uuid().optional(),
    email: z.email().max(254),
    roles: z.array(z.string()).max(1, "A user can only have one role."),
    modules: z.array(z.string()).max(100),
    password: z.string().max(128),
    confirm: z.string(),
  })
  .superRefine((value, ctx) => {
    if (!value.id && value.password.length < 8)
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: "Password must have at least 8 characters",
      });
    if (!value.id && value.password !== value.confirm)
      ctx.addIssue({ code: "custom", path: ["confirm"], message: "Passwords must match" });
  });
export type RoleInput = z.infer<typeof roleInput>;
export type UserInput = z.infer<typeof userInput>;
