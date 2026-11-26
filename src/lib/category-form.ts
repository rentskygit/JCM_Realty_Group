import { z } from "zod";

export function categorySlug(name: string) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export const categorySchema = z.object({
  name: z.string().trim().min(1, "Name is required").refine((value) => Boolean(categorySlug(value)), "Name must contain letters or numbers"),
  icon: z.string().trim().default("bi-house"),
  description: z.string().default(""),
  sort_order: z.number().int("Sort order must be a whole number").default(0),
  is_active: z.boolean().default(true),
});
export type CategoryValues = z.infer<typeof categorySchema>;
export type CategoryInput = z.input<typeof categorySchema>;
export const categoryDefaults: CategoryValues = { name: "", icon: "bi-house", description: "", sort_order: 0, is_active: true };

export function categoryPayload(values: CategoryValues) {
  return { ...values, slug: categorySlug(values.name), icon: values.icon || "bi-house", description: values.description.trim() || null };
}

export function categoryWriteError(code: string | undefined) {
  if (code === "23503") return "Properties in this category block deletion. Move them to another category first.";
  if (code === "23505") return "A category with this name or URL already exists.";
  return "Couldn't save your category changes. Please try again.";
}