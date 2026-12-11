import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { partnerInquiry } from "@/lib/partners";

function missingTable(code?: string) {
  return code === "42P01" || code === "PGRST205";
}

// Pública: cualquiera puede enviar una solicitud (sin iniciar sesión).
export const submitPartnerInquiry = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => partnerInquiry.parse(v))
  .handler(async ({ data }) => {
    // Bots: si llenaron el campo oculto, se responde como si todo hubiera ido bien.
    if (data.website) return { ok: true };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.toLowerCase();
    const recent = await supabaseAdmin
      .from("partner_inquiries")
      .select("id", { count: "exact", head: true })
      .eq("email", email)
      .gte("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString());
    if (recent.error) {
      console.error("[partners] check failed:", recent.error.code, recent.error.message);
      throw new Error(
        missingTable(recent.error.code)
          ? "This form isn't available yet. Please email us instead."
          : "We couldn't send your request. Please try again.",
      );
    }
    if ((recent.count ?? 0) >= 3)
      throw new Error("We already received your request. Our team will contact you soon.");
    const result = await supabaseAdmin.from("partner_inquiries").insert({
      company_name: data.company_name,
      contact_name: data.contact_name,
      email,
      phone: data.phone,
      company_type: data.company_type,
      units: data.units ? Number(data.units) : null,
      cities: data.cities || null,
      message: data.message || null,
    });
    if (result.error) {
      console.error("[partners] insert failed:", result.error.code, result.error.message);
      throw new Error("We couldn't send your request. Please try again.");
    }
    return { ok: true };
  });

async function requirePlatform(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const roles = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .limit(1);
  if (!roles.data?.length)
    throw Object.assign(new Error("Only Super Admin can see partner requests."), {
      statusCode: 403,
    });
  return supabaseAdmin;
}

// Super Admin: solicitudes recibidas
export const listPartnerInquiries = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await requirePlatform(context.userId);
    const result = await db
      .from("partner_inquiries")
      .select(
        "id,company_name,contact_name,email,phone,company_type,units,cities,message,status,company_id,handled_at,created_at,handler:profiles!partner_inquiries_handled_by_fkey(name,email)",
      )
      .order("created_at", { ascending: false })
      .limit(500);
    if (result.error) {
      if (missingTable(result.error.code))
        throw new Error(
          "Partner requests aren't set up yet: run docs/sql/paso-21-solicitudes-socios.sql in Supabase.",
        );
      throw new Error("Couldn't load partner requests.");
    }
    return result.data.map(({ handler, ...row }) => ({
      ...row,
      handledBy: handler ? handler.name || handler.email || "Super Admin" : null,
    }));
  });

export const updatePartnerInquiry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        id: z.uuid(),
        status: z.enum(["new", "contacted", "converted", "dismissed"]),
        companyId: z.uuid().nullable().optional(),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    const db = await requirePlatform(context.userId);
    const result = await db
      .from("partner_inquiries")
      .update({
        status: data.status,
        handled_by: context.userId,
        handled_at: new Date().toISOString(),
        ...(data.companyId !== undefined ? { company_id: data.companyId } : {}),
      })
      .eq("id", data.id)
      .select("id")
      .maybeSingle();
    if (result.error || !result.data) throw new Error("Couldn't update the request.");
    return true;
  });
