import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getApartment = createServerFn({ method: "GET" })
  .inputValidator((input: { slug: string }) => z.object({ slug: z.string().min(1).max(200) }).parse(input))
  .handler(async ({ data }) => {
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("Apartment service is unavailable.");
    const client = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      } },
    });
    const { data: property, error } = await client.from("properties").select(`
      id, slug, address, city, state, zip_code, unit_type, rent, deposit, available_date, bathrooms,
      square_feet, description, restrictions, pet_friendly, max_pets, allow_cats, allow_small_dogs,
      small_dog_max_weight, allow_large_dogs,
      category:property_categories(id, name, icon),
      images:property_images(id, image_path, is_primary, sort_order),
      amenities:property_amenities(option:property_options(id, name, icon)),
      utilities:property_utilities(option:property_options(id, name, icon)),
      lease_term:property_options!lease_term_id(id, name),
      parking_type:property_options!parking_type_id(id, name),
      cooling_system:property_options!cooling_system_id(id, name),
      heating_system:property_options!heating_system_id(id, name),
      laundry:property_options!laundry_id(id, name)
    `).eq("slug", data.slug).eq("status", "active").maybeSingle();
    if (error) throw new Error("Couldn't load this apartment. Please try again.");
    return property;
  });

export const getAdminPropertyNotes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: allowed, error: accessError } = await context.supabase.rpc("has_module", { _uid: context.userId, _module: "properties" });
    if (accessError || allowed !== true) throw new Error("Administrator access required.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { companyScope } = await import("@/lib/company-scope.server");
    const scope = await companyScope(context.userId);
    let query = supabaseAdmin.from("properties").select("id, internal_restrictions").eq("id", data.id);
    // Internal notes: staff of the company that owns the listing, and JCM (operator) staff.
    const { isOperatorCompany } = await import("@/lib/company-scope.server");
    if (scope.companyId && !(await isOperatorCompany(scope.companyId)))
      query = query.eq("company_id", scope.companyId);
    const { data: property, error } = await query.maybeSingle();
    if (error) throw new Error("Couldn't load internal notes.");
    return property;
  });