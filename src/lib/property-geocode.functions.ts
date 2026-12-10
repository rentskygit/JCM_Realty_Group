import { createServerFn } from "@tanstack/react-start";
import { requirePropertyAdmin } from "@/lib/admin.functions";

// Ubica en el mapa las propiedades que aún no tienen coordenadas (por tandas de 8,
// porque Nominatim permite 1 consulta por segundo).
export const geocodeMissingProperties = createServerFn({ method: "POST" })
  .middleware([requirePropertyAdmin])
  .handler(async ({ context }) => {
    const { companyScope } = await import("@/lib/company-scope.server");
    const scope = await companyScope(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { geocodeProperty } = await import("@/lib/geocoding.server");
    let query = supabaseAdmin
      .from("properties")
      .select("id")
      .or("latitude.is.null,longitude.is.null")
      .order("created_at", { ascending: false });
    if (scope.companyId) query = query.eq("company_id", scope.companyId);
    const { data, error } = await query;
    if (error) throw new Error("Couldn't load properties without a location.");
    const batch = (data ?? []).slice(0, 8);
    let located = 0;
    for (const row of batch) if (await geocodeProperty(row.id)) located++;
    return {
      located,
      failed: batch.length - located,
      remaining: (data ?? []).length - batch.length,
    };
  });
