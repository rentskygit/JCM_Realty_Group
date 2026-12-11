import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireCategoryAdmin } from "@/lib/admin.functions";
import { categorySchema, categoryPayload, categoryWriteError, type CategoryValues } from "@/lib/category-form";

export const listAdminCategories = createServerFn({ method: "POST" }).middleware([requireCategoryAdmin]).handler(async ({ context }) => {
  const { companyScope, categoryCompany } = await import("@/lib/company-scope.server");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const scope = await companyScope(context.userId);
  // Categorías únicas para todas las compañías: las de JCM (operadora).
  const owner = await categoryCompany(scope.companyId);
  let query = context.supabase.from("property_categories").select("*").order("sort_order").order("name");
  if (owner) query = query.eq("company_id", owner);
  const { data, error } = await query;
  if (error) {
    console.error("[categories] list failed:", error.code, error.message);
    throw new Error(`Couldn't load categories (${error.code || "unknown error"}).`);
  }
  const categories = data ?? [];
  // Cuántas propiedades (de todas las compañías) usan cada categoría, y el nombre de su compañía.
  const ids = categories.map((c) => c.id);
  const [used, companies] = await Promise.all([
    ids.length ? supabaseAdmin.from("properties").select("category_id").in("category_id", ids) : Promise.resolve({ data: [] as { category_id: string | null }[], error: null }),
    scope.platform && !owner ? supabaseAdmin.from("companies").select("id,name") : Promise.resolve({ data: [] as { id: string; name: string }[], error: null }),
  ]);
  if (used.error || companies.error) {
    console.error("[categories] counts failed:", used.error?.message ?? companies.error?.message);
    throw new Error("Couldn't load categories (counts).");
  }
  const counts = new Map<string, number>();
  for (const row of used.data ?? []) if (row.category_id) counts.set(row.category_id, (counts.get(row.category_id) ?? 0) + 1);
  const names = new Map((companies.data ?? []).map((c) => [c.id, c.name]));
  return categories.map((category) => ({ ...category, properties_count: counts.get(category.id) ?? 0, company_name: scope.platform && !owner ? (names.get(category.company_id) ?? null) : null }));
});

export const getAdminCategory = createServerFn({ method: "POST" }).middleware([requireCategoryAdmin])
  .inputValidator((input: { id: string }) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    const { companyScope, categoryCompany } = await import("@/lib/company-scope.server");
    const scope = await companyScope(context.userId);
    // Categorías únicas para todas las compañías: las de JCM (operadora).
    const owner = await categoryCompany(scope.companyId);
    let query = context.supabase.from("property_categories").select("*").eq("id", data.id);
    if (owner) query = query.eq("company_id", owner);
    const { data: category, error } = await query.maybeSingle();
    if (error) throw new Error("Couldn't load this category.");
    return category;
  });

export const saveAdminCategory = createServerFn({ method: "POST" }).middleware([requireCategoryAdmin])
  .inputValidator((input: { id: string | null; values: CategoryValues }) => z.object({ id: z.string().uuid().nullable(), values: categorySchema }).parse(input))
  .handler(async ({ context, data }) => {
    const { companyScope, writeCompany, auditPlatform, categoryCompany } = await import("@/lib/company-scope.server");
    const scope = await companyScope(context.userId);
    // Categorías únicas para todas las compañías: las de JCM (operadora).
    const owner = await categoryCompany(scope.companyId);
    const payload = categoryPayload(data.values);
    let saved: { id: string; company_id: string } | null;
    let failure: { code: string } | null;
    if (data.id === null) {
      // The company never comes from the browser: staff save in their own company.
      const result = await context.supabase.from("property_categories").insert({ ...payload, company_id: owner ?? writeCompany(scope) }).select("id,company_id").maybeSingle();
      saved = result.data; failure = result.error;
    } else {
      let query = context.supabase.from("property_categories").update(payload).eq("id", data.id);
      if (owner) query = query.eq("company_id", owner);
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
    const { companyScope, auditPlatform, categoryCompany } = await import("@/lib/company-scope.server");
    const scope = await companyScope(context.userId);
    // Categorías únicas para todas las compañías: las de JCM (operadora).
    const owner = await categoryCompany(scope.companyId);
    let query = context.supabase.from("property_categories").delete().eq("id", data.id);
    if (owner) query = query.eq("company_id", owner);
    const { data: deleted, error } = await query.select("id,company_id").maybeSingle();
    if (error) throw new Error(categoryWriteError(error.code));
    if (!deleted) throw new Error("This category no longer exists. Reload the list.");
    await auditPlatform(scope, context.userId, deleted.company_id, "category.delete", "category", deleted.id);
    return { id: deleted.id };
  });
