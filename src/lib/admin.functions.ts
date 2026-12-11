import { createServerFn, createMiddleware } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canManageProperties, storageObjectPath } from "@/lib/admin-properties";
import { LAYOUT_MODULES } from "@/lib/module-access";

// Properties y Categories ahora son módulos asignables (Super Admin siempre los tiene).
function requireModuleAccess(moduleKey: "properties" | "categories") {
  return createMiddleware({ type: "function" }).middleware([requireSupabaseAuth]).server(async ({ context, next }) => {
    const { data, error } = await context.supabase.rpc("has_module", { _uid: context.userId, _module: moduleKey });
    if (error || data !== true) throw new Error("You don't have access to this module.");
    return next();
  });
}
export const requirePropertyAdmin = requireModuleAccess("properties");
export const requireCategoryAdmin = requireModuleAccess("categories");
export const checkAdminAccess = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const [roles, modules] = await Promise.all([context.supabase.from("user_roles").select("role").eq("user_id", context.userId), context.supabase.rpc("my_modules")]);
  if (roles.error || modules.error) throw new Error("Couldn't verify administrator access.");
  return canManageProperties((roles.data ?? []).map((row) => row.role)) || (modules.data ?? []).some((key) => LAYOUT_MODULES.includes(key));
});
export const checkPropertyAdminAccess = createServerFn({ method: "POST" }).middleware([requirePropertyAdmin]).handler(async () => true);
export const checkCategoryAdminAccess = createServerFn({ method: "POST" }).middleware([requireCategoryAdmin]).handler(async () => true);
export const listAdminProperties = createServerFn({ method: "POST" }).middleware([requirePropertyAdmin]).handler(async ({ context }) => {
  const { companyScope, categoryCompany } = await import("@/lib/company-scope.server");
  const scope = await companyScope(context.userId);
  let propertyQuery = context.supabase.from("properties").select("id, slug, address, city, zip_code, unit_type, category_id, rent, status, views_count, company_id, company:companies(name), category:property_categories(name), images:property_images(image_path, is_primary, sort_order)").order("created_at", { ascending: false });
  let categoryQuery = context.supabase.from("property_categories").select("id, name, company_id").order("sort_order");
  if (scope.companyId) {
    propertyQuery = propertyQuery.eq("company_id", scope.companyId);
    categoryQuery = categoryQuery.eq("company_id", (await categoryCompany(scope.companyId)) ?? scope.companyId);
  }
  const [properties, categories] = await Promise.all([propertyQuery, categoryQuery]);
  if (properties.error || categories.error) throw new Error("Couldn't load properties.");
  return { properties: properties.data ?? [], categories: categories.data ?? [], allCompanies: scope.platform && !scope.companyId };
});
export const deleteAdminProperty = createServerFn({ method: "POST" }).middleware([requirePropertyAdmin])
  .inputValidator((input: { id: string }) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { companyScope, assertPropertyInScope, auditPlatform } = await import("@/lib/company-scope.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const scope = await companyScope(context.userId);
    const companyId = await assertPropertyInScope(scope, data.id);
    const { data: images, error: imageError } = await context.supabase.from("property_images").select("image_path").eq("property_id", data.id);
    if (imageError) throw new Error("Couldn't read property photos. Nothing was deleted.");
    const { data: deleted, error } = await context.supabase.from("properties").delete().eq("id", data.id).eq("company_id", companyId).select("id").maybeSingle();
    if (error) throw new Error("Couldn't delete the property. Please try again.");
    if (!deleted) throw new Error("Property not found. Refresh the list.");
    await auditPlatform(scope, context.userId, companyId, "property.delete", "property", data.id);
    const origin = process.env["SUPABASE_URL"];
    if (!origin) return { cleanupFailed: true };
    const paths = [...new Set((images ?? []).flatMap((image) => {
      const path = storageObjectPath(image.image_path, origin);
      return path ? [path] : [];
    }))];
    if (!paths.length) return { cleanupFailed: false };
    // Preserve files referenced by another listing (of any company), including absolute URL references.
    const { data: remaining, error: remainingError } = await supabaseAdmin.from("property_images").select("image_path");
    if (remainingError) return { cleanupFailed: true };
    const shared = new Set((remaining ?? []).map((image) => storageObjectPath(image.image_path, origin)));
    const removable = paths.filter((path) => !shared.has(path));
    if (!removable.length) return { cleanupFailed: false };
    const { error: cleanupError } = await supabaseAdmin.storage.from("property-media").remove(removable);
    return { cleanupFailed: Boolean(cleanupError) };
  });
