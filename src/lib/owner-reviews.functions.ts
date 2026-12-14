import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Aplicaciones por propiedad: el equipo de JCM las envía al dueño de la propiedad
// y el dueño (compañía socia) las aprueba o rechaza. Todo pasa por el servidor.

export const REVIEW_STATUSES = ["sent", "approved", "rejected", "withdrawn"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

function denied(message = "Access denied"): never {
  throw Object.assign(new Error(message), { statusCode: 403 });
}
function sqlError(error: { code?: string; message: string }) {
  return new Error(
    error.code === "PGRST202" || error.code === "PGRST205" || error.code === "42P01"
      ? "Application reviews aren't set up yet: run docs/sql/paso-19-jcm-operador.sql in Supabase."
      : error.message,
  );
}

const withModule = (moduleKey: string) =>
  createMiddleware({ type: "function" })
    .middleware([requireSupabaseAuth])
    .server(async ({ next, context }) => {
      const { data } = await context.supabase.rpc("has_module", {
        _uid: context.userId,
        _module: moduleKey,
      });
      if (data !== true) denied();
      const { companyScope } = await import("@/lib/company-scope.server");
      return next({ context: { scope: await companyScope(context.userId) } });
    });

const reviewProjection =
  "id,status,jcm_note,owner_note,sent_at,decided_at,company_id,application_id,client_id,property_id," +
  "client:profiles!property_applications_client_id_fkey(name,email,phone)," +
  "property:properties(address,unit_type,city,state,rent)," +
  "company:companies(name)," +
  "sender:profiles!property_applications_sent_by_fkey(name,email)," +
  "decider:profiles!property_applications_decided_by_fkey(name,email)";

type ReviewRow = {
  id: string;
  status: string;
  jcm_note: string | null;
  owner_note: string | null;
  sent_at: string;
  decided_at: string | null;
  company_id: string;
  application_id: string | null;
  client_id: string;
  property_id: string;
  client: { name: string | null; email: string | null; phone: string | null } | null;
  property: {
    address: string;
    unit_type: string;
    city: string | null;
    state: string | null;
    rent: number | null;
  } | null;
  company: { name: string } | null;
  sender: { name: string | null; email: string | null } | null;
  decider: { name: string | null; email: string | null } | null;
};
function shape(r: ReviewRow) {
  return {
    id: r.id,
    status: r.status as ReviewStatus,
    jcmNote: r.jcm_note,
    ownerNote: r.owner_note,
    sentAt: r.sent_at,
    decidedAt: r.decided_at,
    companyId: r.company_id,
    companyName: r.company?.name ?? null,
    applicationId: r.application_id,
    clientId: r.client_id,
    client: {
      name: r.client?.name || r.client?.email || "Client",
      email: r.client?.email ?? null,
      phone: r.client?.phone ?? null,
    },
    propertyId: r.property_id,
    property: r.property
      ? `${r.property.address} — ${r.property.unit_type}${r.property.city ? `, ${r.property.city}` : ""}`
      : "Property",
    rent: r.property?.rent ?? null,
    sentBy: r.sender ? r.sender.name || r.sender.email || "JCM" : "JCM",
    decidedBy: r.decider ? r.decider.name || r.decider.email || "Owner" : null,
  };
}
export type OwnerReview = ReturnType<typeof shape>;
// También los usa la API de compañías (/api/v1)
export { reviewProjection as REVIEW_PROJECTION, shape as shapeReview };
export type { ReviewRow };

// ---------- Dueño de la propiedad ----------
export const listOwnerReviews = createServerFn({ method: "POST" })
  .middleware([withModule("owner_reviews")])
  .inputValidator((v: unknown) =>
    z
      .object({
        status: z.enum(["sent", "approved", "rejected", "withdrawn", "all"]).catch("sent"),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let query = supabaseAdmin
      .from("property_applications")
      .select(reviewProjection)
      .order("sent_at", { ascending: false })
      .limit(500);
    if (context.scope.companyId) query = query.eq("company_id", context.scope.companyId);
    if (data.status !== "all") query = query.eq("status", data.status);
    const result = await query;
    if (result.error) throw sqlError(result.error);
    return {
      rows: (result.data as unknown as ReviewRow[]).map(shape),
      allCompanies: context.scope.platform && !context.scope.companyId,
    };
  });

export const getOwnerReview = createServerFn({ method: "POST" })
  .middleware([withModule("owner_reviews")])
  .inputValidator((v: unknown) => z.object({ id: z.uuid() }).parse(v))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin
      .from("property_applications")
      .select(reviewProjection)
      .eq("id", data.id)
      .maybeSingle();
    if (result.error) throw sqlError(result.error);
    const row = result.data as unknown as ReviewRow | null;
    // Una empresa solo abre las aplicaciones de sus propias propiedades.
    if (!row || (context.scope.companyId && row.company_id !== context.scope.companyId))
      denied("Application not found.");
    let application = row.application_id
      ? await supabaseAdmin
          .from("applications")
          .select("id,user_id,data,submitted_at,created_at,updated_at,last_edited_by")
          .eq("id", row.application_id)
          .maybeSingle()
      : null;
    if (!application?.data)
      application = await supabaseAdmin
        .from("applications")
        .select("id,user_id,data,submitted_at,created_at,updated_at,last_edited_by")
        .eq("user_id", row.client_id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
    return { review: shape(row), application: application?.data ?? null };
  });

export const decideOwnerReview = createServerFn({ method: "POST" })
  .middleware([withModule("owner_reviews")])
  .inputValidator((v: unknown) =>
    z
      .object({
        id: z.uuid(),
        decision: z.enum(["approved", "rejected"]),
        note: z.string().trim().max(2000, "The note can have at most 2000 characters."),
      })
      .refine((v) => v.decision === "approved" || v.note.length >= 3, {
        path: ["note"],
        message: "Write the reason for the rejection.",
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const row = await supabaseAdmin
      .from("property_applications")
      .select("company_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!row.data || (context.scope.companyId && row.data.company_id !== context.scope.companyId))
      denied("Application not found.");
    const result = await supabaseAdmin.rpc("decide_property_application", {
      p_actor: context.userId,
      p_id: data.id,
      p_decision: data.decision,
      p_note: data.note,
    });
    if (result.error) throw sqlError(result.error);
    return true;
  });

// ---------- Equipo de JCM (desde la ficha del cliente) ----------
export const listClientPropertyApplications = createServerFn({ method: "POST" })
  .middleware([withModule("applications")])
  .inputValidator((v: unknown) => z.object({ clientId: z.uuid() }).parse(v))
  .handler(async ({ context, data }) => {
    const { assertClientInScope } = await import("@/lib/company-scope.server");
    await assertClientInScope(context.scope, data.clientId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin
      .from("property_applications")
      .select(reviewProjection)
      .eq("client_id", data.clientId)
      .order("sent_at", { ascending: false });
    if (result.error) throw sqlError(result.error);
    return (result.data as unknown as ReviewRow[]).map(shape);
  });

export const sendPropertyApplication = createServerFn({ method: "POST" })
  .middleware([withModule("applications")])
  .inputValidator((v: unknown) =>
    z
      .object({
        clientId: z.uuid(),
        propertyId: z.uuid("Select the property."),
        note: z.string().trim().max(2000, "The note can have at most 2000 characters."),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    const { assertClientInScope, assertPropertyWorkable } =
      await import("@/lib/company-scope.server");
    await Promise.all([
      assertClientInScope(context.scope, data.clientId),
      assertPropertyWorkable(context.scope, data.propertyId),
    ]);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("send_property_application", {
      p_actor: context.userId,
      p_client: data.clientId,
      p_property: data.propertyId,
      p_note: data.note,
    });
    if (result.error) throw sqlError(result.error);
    return { id: result.data as string };
  });

export const withdrawPropertyApplication = createServerFn({ method: "POST" })
  .middleware([withModule("applications")])
  .inputValidator((v: unknown) => z.object({ id: z.uuid() }).parse(v))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const row = await supabaseAdmin
      .from("property_applications")
      .select("client_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!row.data) denied("Application not found.");
    const { assertClientInScope } = await import("@/lib/company-scope.server");
    await assertClientInScope(context.scope, row.data.client_id);
    const result = await supabaseAdmin.rpc("withdraw_property_application", {
      p_actor: context.userId,
      p_id: data.id,
    });
    if (result.error) throw sqlError(result.error);
    return true;
  });
