import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireCategoryAdmin } from "@/lib/admin.functions";
import { categorySchema, categoryPayload, categoryWriteError, type CategoryValues } from "@/lib/category-form";

export const listAdminCategories = createServerFn({ method: "POST" }).middleware([requireCategoryAdmin]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.from("property_categories").select("*, properties(count)").order("sort_order").order("name");
  if (error) throw new Error("Couldn't load categories.");
  return (data ?? []).map(({ properties, ...category }) => ({ ...category, properties_count: properties[0]?.count ?? 0 }));
});

export const getAdminCategory = createServerFn({ method: "POST" }).middleware([requireCategoryAdmin])
  .inputValidator((input: { id: string }) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    const { data: category, error } = await context.supabase.from("property_categories").select("*").eq("id", data.id).maybeSingle();
    if (error) throw new Error("Couldn't load this category.");
    return category;
  });

export const saveAdminCategory = createServerFn({ method: "POST" }).middleware([requireCategoryAdmin])
  .inputValidator((input: { id: string | null; values: CategoryValues }) => z.object({ id: z.string().uuid().nullable(), values: categorySchema }).parse(input))
  .handler(async ({ context, data }) => {
    const payload = categoryPayload(data.values);
    const query = data.id === null
      ? context.supabase.from("property_categories").insert(payload)
      : context.supabase.from("property_categories").update(payload).eq("id", data.id);
    const { data: saved, error } = await query.select("id").maybeSingle();
    if (error) throw new Error(categoryWriteError(error.code));
    if (!saved) throw new Error("This category no longer exists. Reload the list and try again.");
    return saved;
  });

export const deleteAdminCategory = createServerFn({ method: "POST" }).middleware([requireCategoryAdmin])
  .inputValidator((input: { id: string }) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    const { data: deleted, error } = await context.supabase.from("property_categories").delete().eq("id", data.id).select("id").maybeSingle();
    if (error) throw new Error(categoryWriteError(error.code));
    if (!deleted) throw new Error("This category no longer exists. Reload the list.");
    return deleted;
  });