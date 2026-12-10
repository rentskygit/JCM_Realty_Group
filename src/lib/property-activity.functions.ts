import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requirePropertyAdmin } from "@/lib/admin.functions";

// Trazabilidad de una propiedad: quién la rentó, quién agendó showings y a quién le interesa.
export const getPropertyActivity = createServerFn({ method: "POST" })
  .middleware([requirePropertyAdmin])
  .inputValidator((v: unknown) => z.object({ id: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { companyScope, assertPropertyInScope } = await import("@/lib/company-scope.server");
    const companyId = await assertPropertyInScope(await companyScope(context.userId), data.id);
    const [property, showings, interest, rented, history] = await Promise.all([
      supabaseAdmin
        .from("properties")
        .select("id,address,unit_type,status")
        .eq("id", data.id)
        .maybeSingle(),
      supabaseAdmin
        .from("showings")
        .select("id,user_id,showing_date,showing_time,status")
        .eq("property_id", data.id)
        .order("showing_date", { ascending: false })
        .limit(200),
      supabaseAdmin
        .from("company_clients")
        .select("client_id")
        .eq("company_id", companyId)
        .eq("property_of_interest_id", data.id)
        .limit(200),
      supabaseAdmin
        .from("client_pipeline")
        .select("client_id,updated_at")
        .eq("company_id", companyId)
        .eq("rented_property_id", data.id)
        .eq("status", "rented")
        .maybeSingle(),
      supabaseAdmin
        .from("client_status_events")
        .select("id,client_id,status,created_at")
        .eq("property_id", data.id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    if (!property.data) throw new Error("Property not found.");
    const interested = { data: (interest.data ?? []).map((row) => ({ id: row.client_id })) };
    if (rented.error || history.error)
      console.error("[property activity]", rented.error?.message ?? history.error?.message);

    // Nombres y estado actual de todos los clientes que aparecen
    const ids = [
      ...new Set([
        ...(showings.data ?? []).map((s) => s.user_id),
        ...(interested.data ?? []).map((p) => p.id),
        ...(rented.data ? [rented.data.client_id] : []),
        ...(history.data ?? []).map((h) => h.client_id),
      ]),
    ];
    const [people, stages] = ids.length
      ? await Promise.all([
          supabaseAdmin.from("profiles").select("id,name,email").in("id", ids),
          supabaseAdmin
            .from("client_pipeline")
            .select("client_id,status")
            .eq("company_id", companyId)
            .in("client_id", ids),
        ])
      : [{ data: [] }, { data: [] }];
    const who = new Map((people.data ?? []).map((p) => [p.id, p.name || p.email || "Client"]));
    const stage = new Map((stages.data ?? []).map((s) => [s.client_id, s.status]));
    const client = (id: string) => ({
      id,
      name: who.get(id) ?? "Client",
      status: stage.get(id) ?? "new",
    });

    const list = showings.data ?? [];
    return {
      property: property.data,
      rentedBy: rented.data
        ? { ...client(rented.data.client_id), since: rented.data.updated_at }
        : null,
      stats: {
        showings: list.length,
        showingClients: new Set(list.map((s) => s.user_id)).size,
        upcoming: list.filter(
          (s) =>
            s.showing_date >=
              new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(
                new Date(),
              ) && s.status !== "cancelled",
        ).length,
        interested: (interested.data ?? []).length,
      },
      showings: list.map((s) => ({
        id: s.id,
        date: s.showing_date,
        time: s.showing_time,
        status: s.status ?? "pending",
        client: client(s.user_id),
      })),
      interested: (interested.data ?? []).map((p) => client(p.id)),
      history: (history.data ?? []).map((h) => ({
        id: h.id,
        status: h.status,
        created_at: h.created_at,
        client: client(h.client_id),
      })),
    };
  });

// Cliente que tiene rentada la propiedad (para la alerta antes de cambiarle el estado).
export const getPropertyRental = createServerFn({ method: "POST" })
  .middleware([requirePropertyAdmin])
  .inputValidator((v: unknown) => z.object({ id: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { companyScope, assertPropertyInScope } = await import("@/lib/company-scope.server");
    const companyId = await assertPropertyInScope(await companyScope(context.userId), data.id);
    const rental = await supabaseAdmin
      .from("client_pipeline")
      .select("client_id")
      .eq("company_id", companyId)
      .eq("rented_property_id", data.id)
      .eq("status", "rented")
      .maybeSingle();
    if (!rental.data) return null;
    const { data: person } = await supabaseAdmin
      .from("profiles")
      .select("name,email")
      .eq("id", rental.data.client_id)
      .maybeSingle();
    return { clientId: rental.data.client_id, name: person?.name || person?.email || "A client" };
  });
