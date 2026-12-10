import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireCategoryAdmin } from "@/lib/admin.functions";
import { categorySchema, categoryPayload, categoryWriteError, type CategoryValues } from "@/lib/category-form";

export const listAdminCategories = createServerFn({ method: "POST" }).middleware([requireCategoryAdmin]).handler(async ({ context }) => {
  const { companyScope } = await import("@/lib/company-scope.server");
  const scope = await companyScope(context.userId);
  let query = context.supabase.from("property_categories").select("*, properties(count), company:companies(name)").order("sort_order").order("name");
  if (scope.companyId) query = query.eq("company_id", scope.companyId);
  const { data, error } = await query;
  if (error) throw new Error("Couldn't load categories.");
  return (data ?? []).map(({ properties, company, ...category }) => ({ ...category, properties_count: properties[0]?.count ?? 0, company_name: scope.platform && !scope.companyId ? (company?.name ?? null) : null }));
});

export const getAdminCategory = createServerFn({ method: "POST" }).middleware([requireCategoryAdmin])
  .inputValidator((input: { id: string }) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    const { companyScope } = await import("@/lib/company-scope.server");
    const scope = await companyScope(context.userId);
    let query = context.supabase.from("property_categories").select("*").eq("id", data.id);
    if (scope.companyId) query = query.eq("company_id", scope.companyId);
    const { data: category, error } = await query.maybeSingle();
    if (error) throw new Error("Couldn't load this category.");
    return category;
  });

export const saveAdminCategory = createServerFn({ method: "POST" }).middleware([requireCategoryAdmin])
  .inputValidator((input: { id: string | null; values: CategoryValues }) => z.object({ id: z.string().uuid().nullable(), values: categorySchema }).parse(input))
  .handler(async ({ context, data }) => {
    const { companyScope, writeCompany, auditPlatform } = await import("@/lib/company-scope.server");
    const scope = await companyScope(context.userId);
    const payload = categoryPayload(data.values);
    let saved: { id: string; company_id: string } | null;
    let failure: { code: string } | null;
    if (data.id === null) {
      // The company never comes from the browser: staff save in their own company.
      const result = await context.supabase.from("property_categories").insert({ ...payload, company_id: writeCompany(scope) }).select("id,company_id").maybeSingle();
      saved = result.data; failure = result.error;
    } else {
      let query = context.supabase.from("property_categories").update(payload).eq("id", data.id);
      if (scope.companyId) query = query.eq("company_id", scope.companyId);
      const result = await query.select("id,company_id").maybeSingle();
      saved = result.data; failure = result.error;
    }
    if (failure) throw new Error(categoryWriteError(failure.code));
    if (!saved) throw new Error("This category no longer exists. Reload the list and try again.");
    await auditPlatform(scope, context.userId, saved.company_id, data.id ? "category.update" : "category.create", "category", saved.id, { name: payload.name });
    return { id: saved.id };
  });

export const deleteAdminCategory = createServerFn({ method: "POST" }).middleware([requireCategoryAdmin])
  .inputValidator((input: { id: string }) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    const { companyScope, auditPlatform } = await import("@/lib/company-scope.server");
    const scope = await companyScope(context.userId);
    let query = context.supabase.from("property_categories").delete().eq("id", data.id);
    if (scope.companyId) query = query.eq("company_id", scope.companyId);
    const { data: deleted, error } = await query.select("id,company_id").maybeSingle();
    if (error) throw new Error(categoryWriteError(error.code));
    if (!deleted) throw new Error("This category no longer exists. Reload the list.");
    await auditPlatform(scope, context.userId, deleted.company_id, "category.delete", "category", deleted.id);
    return { id: deleted.id };
  });
