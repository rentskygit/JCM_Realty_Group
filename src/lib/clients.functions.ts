import { createServerFn, createMiddleware } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { clientsFilters, assignmentInput, clientPage } from "@/lib/clients";
import { NO_COMPANY_SELECTED } from "@/lib/company";
import type { CompanyScope } from "@/lib/company-scope.server";
function requireClients(assign = false) {
  return createMiddleware({ type: "function" })
    .middleware([requireSupabaseAuth])
    .server(async ({ context, next }) => {
      for (const key of assign ? ["clients", "clients_assign"] : ["clients"]) {
        const result = await context.supabase.rpc("has_module", {
          _uid: context.userId,
          _module: key,
        });
        if (result.error || !result.data) throw new Error("Access denied");
      }
      const { companyScope } = await import("@/lib/company-scope.server");
      return next({ context: { scope: await companyScope(context.userId) } });
    });
}
export const listClients = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .inputValidator((v: unknown) => clientsFilters.parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { page, ...filters } = data;
    const result = await supabaseAdmin.rpc("list_clients_page_v2", {
      p_actor: context.userId,
      p_filters: filters,
      p_page: page,
      p_company: context.scope.companyId as unknown as string,
    });
    if (result.error) {
      console.error("[clients] list failed:", result.error.code, result.error.message);
      throw new Error(
        result.error.code === "PGRST202"
          ? "Run docs/sql/paso-25-filtros-clientes.sql in Supabase to turn on the new filters."
          : "Couldn't load clients.",
      );
    }
    return clientPage.parse(result.data);
  });
export const listAgents = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .handler(async ({ context }) => {
    const { readClientAgents } = await import("@/lib/clients-options.server");
    return readClientAgents(context.scope);
  });
export const listActiveProperties = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .handler(async ({ context }) => {
    const { readActiveClientProperties } = await import("@/lib/clients-options.server");
    return readActiveClientProperties(context.scope);
  });
export const assignClient = createServerFn({ method: "POST" })
  .middleware([requireClients(true)])
  .inputValidator((v: unknown) => assignmentInput.parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("assign_client", {
      p_actor: context.userId,
      p_client_id: data.clientId,
      p_agent_id: data.agentId as unknown as string,
      p_property_id: data.propertyId as unknown as string,
      p_company: context.scope.companyId as unknown as string,
    });
    if (result.error) throw new Error(result.error.message);
    return true;
  });

// Ficha del cliente: datos básicos + ids de su qualification y application.
export const getClientOverview = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .inputValidator((v: unknown) => z.object({ id: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { clientCompany } = await import("@/lib/company-scope.server");
    // Throws when the client does not belong to the caller's company.
    const companyId = await clientCompany(context.scope, data.id);
    const profile = await supabaseAdmin
      .from("profiles")
      .select("id,name,email,phone,created_at")
      .eq("id", data.id)
      .maybeSingle();
    if (profile.error) throw new Error("Couldn't load this client.");
    if (!profile.data) throw new Error("Client not found.");
    // Adviser and property of interest are kept per company.
    const link = companyId
      ? (
          await supabaseAdmin
            .from("company_clients")
            .select("assigned_adviser_id,property_of_interest_id")
            .eq("company_id", companyId)
            .eq("client_id", data.id)
            .maybeSingle()
        ).data
      : null;
    const p = {
      ...profile.data,
      assigned_adviser_id: link?.assigned_adviser_id ?? null,
      property_of_interest_id: link?.property_of_interest_id ?? null,
    };
    const [qualification, application, agent, property] = await Promise.all([
      supabaseAdmin.from("qualifications").select("id").eq("user_id", p.id).limit(1).maybeSingle(),
      supabaseAdmin.from("applications").select("id").eq("user_id", p.id).limit(1).maybeSingle(),
      p.assigned_adviser_id
        ? supabaseAdmin
            .from("profiles")
            .select("name")
            .eq("id", p.assigned_adviser_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      p.property_of_interest_id
        ? supabaseAdmin
            .from("properties")
            .select("address,unit_type,city")
            .eq("id", p.property_of_interest_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    return {
      id: p.id,
      name: p.name,
      email: p.email,
      phone: p.phone,
      created_at: p.created_at,
      qualification_id: qualification.data?.id ?? null,
      application_id: application.data?.id ?? null,
      agent: agent.data?.name ?? null,
      property_id: p.property_of_interest_id ?? null,
      property: property.data
        ? `${property.data.address} — ${property.data.unit_type}${property.data.city ? `, ${property.data.city}` : ""}`
        : null,
    };
  });

// ---------- Vista del cliente: resumen del proceso ----------
export const getClientProgress = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .inputValidator((v: unknown) => z.object({ id: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { assertClientInScope } = await import("@/lib/company-scope.server");
    await assertClientInScope(context.scope, data.id);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(
      new Date(),
    );
    let total = supabaseAdmin
      .from("showings")
      .select("id", { count: "exact", head: true })
      .eq("user_id", data.id);
    let next = supabaseAdmin
      .from("showings")
      .select("showing_date,showing_time,status")
      .eq("user_id", data.id);
    if (context.scope.companyId) {
      total = total.eq("company_id", context.scope.companyId);
      next = next.eq("company_id", context.scope.companyId);
    }
    const [showings, upcoming] = await Promise.all([
      total,
      next
        .gte("showing_date", today)
        .neq("status", "cancelled")
        .order("showing_date")
        .order("time_order")
        .limit(1)
        .maybeSingle(),
    ]);
    return {
      showings: showings.count ?? 0,
      nextShowing: upcoming.data
        ? { date: upcoming.data.showing_date, time: upcoming.data.showing_time }
        : null,
    };
  });

// ---------- Notas internas del staff ----------
async function notesFor(clientId: string, scope: CompanyScope) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { assertClientInScope } = await import("@/lib/company-scope.server");
  await assertClientInScope(scope, clientId);
  // Notes are private to the company that wrote them.
  let query = supabaseAdmin
    .from("client_notes")
    .select("id,body,created_at,author_id,author:profiles!client_notes_author_id_fkey(name,email)")
    .eq("client_id", clientId);
  if (scope.companyId) query = query.eq("company_id", scope.companyId);
  const { data, error } = await query.order("created_at", { ascending: false }).limit(200);
  if (error) {
    console.error("[client notes] list failed:", error.code, error.message);
    throw new Error(
      error.code === "PGRST205" || error.code === "42P01"
        ? "Notes aren't set up yet: run docs/sql/paso-14-notas-clientes.sql in Supabase."
        : "Couldn't load notes.",
    );
  }
  return (data ?? []).map((n) => {
    const author = Array.isArray(n.author) ? n.author[0] : n.author;
    return {
      id: n.id,
      body: n.body,
      created_at: n.created_at,
      author_id: n.author_id,
      author: author?.name || author?.email || "Former staff member",
    };
  });
}

export const listClientNotes = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .inputValidator((v: unknown) => z.object({ clientId: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => notesFor(data.clientId, context.scope));

export const addClientNote = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .inputValidator((v: unknown) =>
    z.object({ clientId: z.uuid(), body: z.string().trim().min(1).max(2000) }).parse(v),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { clientCompany, auditPlatform } = await import("@/lib/company-scope.server");
    const companyId = await clientCompany(context.scope, data.clientId);
    if (!companyId) throw new Error(NO_COMPANY_SELECTED);
    const { error } = await supabaseAdmin.from("client_notes").insert({
      client_id: data.clientId,
      author_id: context.userId,
      body: data.body,
      company_id: companyId,
    });
    if (error) throw new Error("Couldn't save the note.");
    await auditPlatform(context.scope, context.userId, companyId, "client.note.add", "client", data.clientId);
    return notesFor(data.clientId, context.scope);
  });

export const deleteClientNote = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .inputValidator((v: unknown) => z.object({ id: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: note } = await supabaseAdmin
      .from("client_notes")
      .select("id,client_id,author_id,company_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!note || (context.scope.companyId && note.company_id !== context.scope.companyId))
      throw new Error("Note not found.");
    if (note.author_id !== context.userId) {
      const { data: isAdmin } = await context.supabase.rpc("is_admin", { _uid: context.userId });
      if (isAdmin !== true)
        throw new Error("Only the author or an administrator can delete this note.");
    }
    await supabaseAdmin.from("client_notes").delete().eq("id", note.id);
    const { auditPlatform } = await import("@/lib/company-scope.server");
    await auditPlatform(context.scope, context.userId, note.company_id, "client.note.delete", "client", note.client_id);
    return notesFor(note.client_id, context.scope);
  });

// Solo la propiedad de interés (Advisers y cualquiera con el módulo Clients).
export const setClientProperty = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .inputValidator((v: unknown) =>
    z.object({ clientId: z.uuid(), propertyId: z.uuid().nullable() }).parse(v),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("set_client_property", {
      p_actor: context.userId,
      p_client_id: data.clientId,
      p_property_id: data.propertyId as unknown as string,
      p_company: context.scope.companyId as unknown as string,
    });
    if (result.error) throw new Error(result.error.message);
    return true;
  });

// ---------- Estado del cliente (trazabilidad) ----------
const statusValue = z.enum([
  "new",
  "qualified",
  "showing",
  "application",
  "approved",
  "rejected",
  "disqualified",
  "rented",
]);

export const getClientStatus = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .inputValidator((v: unknown) => z.object({ id: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { clientCompany } = await import("@/lib/company-scope.server");
    // The status of a client is kept per company.
    const companyId = await clientCompany(context.scope, data.id);
    let history = supabaseAdmin
      .from("client_status_events")
      .select(
        "id,status,created_at,property:properties(address,unit_type),actor:profiles!client_status_events_changed_by_fkey(name,email)",
      )
      .eq("client_id", data.id);
    if (companyId) history = history.eq("company_id", companyId);
    const [pipeline, events] = await Promise.all([
      companyId
        ? supabaseAdmin
            .from("client_pipeline")
            .select("status,rented_property_id,updated_at")
            .eq("company_id", companyId)
            .eq("client_id", data.id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      history.order("created_at", { ascending: false }).limit(50),
    ]);
    if (pipeline.error || events.error) {
      const error = pipeline.error ?? events.error;
      console.error("[client status] failed:", error?.code, error?.message);
      throw new Error(
        error?.code === "PGRST205" || error?.code === "42P01"
          ? "Client statuses aren't set up yet: run docs/sql/paso-16-roles-estados.sql in Supabase."
          : "Couldn't load the client status.",
      );
    }
    let rented: { id: string; address: string; unit_type: string; city: string | null } | null =
      null;
    if (pipeline.data?.status === "rented" && pipeline.data.rented_property_id) {
      const { data: prop } = await supabaseAdmin
        .from("properties")
        .select("id,address,unit_type,city")
        .eq("id", pipeline.data.rented_property_id)
        .maybeSingle();
      rented = prop ?? null;
    }
    return {
      status: statusValue.catch("new").parse(pipeline.data?.status ?? "new"),
      updated_at: pipeline.data?.updated_at ?? null,
      rented,
      events: (events.data ?? []).map((e) => {
        const property = Array.isArray(e.property) ? e.property[0] : e.property;
        const actor = Array.isArray(e.actor) ? e.actor[0] : e.actor;
        return {
          id: e.id,
          status: statusValue.catch("new").parse(e.status),
          created_at: e.created_at,
          property: property ? `${property.address} — ${property.unit_type}` : null,
          by: actor ? actor.name || actor.email || "Staff" : "Automatic",
        };
      }),
    };
  });

// Propiedades que se pueden asignar como rentadas (activas + la que ya tiene el cliente)
export const listRentableProperties = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let query = supabaseAdmin
      .from("properties")
      .select("id,address,unit_type,city,status")
      .in("status", ["active", "rented"])
      .order("address");
    const { isOperatorCompany } = await import("@/lib/company-scope.server");
    if (context.scope.companyId && !(await isOperatorCompany(context.scope.companyId)))
      query = query.eq("company_id", context.scope.companyId);
    const { data, error } = await query;
    if (error) throw new Error("Couldn't load properties.");
    return data ?? [];
  });

export const setClientStatus = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .inputValidator((v: unknown) =>
    z
      .object({ clientId: z.uuid(), status: statusValue, propertyId: z.uuid().nullable() })
      .refine((d) => d.status !== "rented" || d.propertyId, "Select the property that was rented.")
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("set_client_status", {
      p_actor: context.userId,
      p_client_id: data.clientId,
      p_status: data.status,
      p_property_id: (data.status === "rented" ? data.propertyId : null) as unknown as string,
      p_company: context.scope.companyId as unknown as string,
    });
    if (result.error) throw new Error(result.error.message);
    return true;
  });
