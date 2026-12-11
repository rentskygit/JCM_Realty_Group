import { createServerFn, createMiddleware } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  scheduleInput,
  pageInput,
  showingClientsFilters,
  clientShowingsFilters,
  showingStatus,
  showingClientsPage,
  showingProjection,
  assertShowingDate,
  assertShowingDelete,
  canReschedule,
  MY_SHOWINGS_PAGE_SIZE,
} from "@/lib/showings";
const idInput = z.object({ id: z.uuid() });
const propertyInput = z.object({ propertyId: z.uuid() });
const requireShowings = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ context, next }) => {
    const [access, all] = await Promise.all([
      context.supabase.rpc("has_module", { _uid: context.userId, _module: "showings" }),
      context.supabase.rpc("has_module", { _uid: context.userId, _module: "showings_all" }),
    ]);
    if (access.error || !access.data || all.error)
      throw Object.assign(new Error("Access denied"), { statusCode: 403 });
    const { companyScope } = await import("@/lib/company-scope.server");
    return next({
      context: { showingsAll: Boolean(all.data), scope: await companyScope(context.userId) },
    });
  });
export const getShowingEligibility = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => propertyInput.parse(v))
  .handler(async ({ context }) => {
    const { fullDates } = await import("@/lib/showings-data.server");
    const [q, dates] = await Promise.all([
      context.supabase.from("qualifications").select("id").eq("user_id", context.userId).limit(1),
      fullDates(context.supabase, context.userId),
    ]);
    if (q.error) throw new Error(q.error.message);
    return { authenticated: true, hasQualification: Boolean(q.data.length), fullDates: dates };
  });
export const createMyShowing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => scheduleInput.extend({ propertyId: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    assertShowingDate(data.date);
    const [q, p] = await Promise.all([
      context.supabase.from("qualifications").select("id").eq("user_id", context.userId).limit(1),
      context.supabase
        .from("properties")
        .select("id,company_id")
        .eq("id", data.propertyId)
        .eq("status", "active")
        .maybeSingle(),
    ]);
    if (q.error || p.error) throw new Error(q.error?.message ?? p.error?.message);
    if (!q.data?.length)
      throw new Error("You must complete your qualification before scheduling a showing.");
    if (!p.data) throw new Error("This property is not available for showings.");
    const r = await context.supabase
      .from("showings")
      .insert({
        user_id: context.userId,
        property_id: data.propertyId,
        // The database always sets the company of the property; this only satisfies the insert.
        company_id: p.data.company_id,
        showing_date: data.date,
        showing_time: data.time,
        status: "pending",
      })
      .select("id")
      .single();
    if (r.error) throw new Error(r.error.message);
    return r.data.id;
  });
export const listMyShowings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => pageInput.parse(v))
  .handler(async ({ data, context }) => {
    const { fullDates } = await import("@/lib/showings-data.server");
    const [r, dates] = await Promise.all([
      context.supabase
        .from("showings")
        .select(showingProjection, { count: "exact" })
        .eq("user_id", context.userId)
        .order("showing_date", { ascending: false })
        .order("time_order", { ascending: false })
        .order("id")
        .range((data.page - 1) * MY_SHOWINGS_PAGE_SIZE, data.page * MY_SHOWINGS_PAGE_SIZE - 1),
      fullDates(context.supabase, context.userId),
    ]);
    if (r.error) throw new Error(r.error.message);
    return { rows: r.data, total: r.count ?? 0, fullDates: dates };
  });
export const rescheduleMyShowing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => scheduleInput.extend({ id: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    assertShowingDate(data.date);
    const old = await context.supabase
      .from("showings")
      .select("status")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (old.error) throw new Error(old.error.message);
    if (!old.data) throw new Error("Showing not found");
    if (!canReschedule(old.data.status))
      throw new Error("This showing can no longer be rescheduled.");
    const r = await context.supabase
      .from("showings")
      .update({ showing_date: data.date, showing_time: data.time })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .in("status", ["pending", "confirmed"])
      .select("id")
      .maybeSingle();
    if (r.error) throw new Error(r.error.message);
    if (!r.data) throw new Error("This showing can no longer be rescheduled.");
    return true;
  });
export const deleteMyShowing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => idInput.parse(v))
  .handler(async ({ data, context }) => {
    const r = await context.supabase
      .from("showings")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .select("id")
      .maybeSingle();
    if (r.error) throw new Error(r.error.message);
    if (!r.data) throw new Error("Showing not found");
    return true;
  });
export const getUpcomingShowingCount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { showingToday } = await import("@/lib/showings");
    const today = showingToday();
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    // Franjas de 30 minutos desde las 8:00am: la siguiente que todavía no empezó
    const nextOrder = Math.max(1, Math.ceil((hour * 60 + minute - 8 * 60) / 30) + 1);
    const r = await context.supabase
      .from("showings")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId)
      .in("status", ["pending", "confirmed"])
      .or(`showing_date.gt.${today},and(showing_date.eq.${today},time_order.gte.${nextOrder})`);
    if (r.error) throw new Error(r.error.message);
    return r.count ?? 0;
  });
export const listShowingClients = createServerFn({ method: "POST" })
  .middleware([requireShowings])
  .inputValidator((v: unknown) => showingClientsFilters.parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const r = await supabaseAdmin.rpc("list_showing_clients_page", {
      p_actor: context.userId,
      p_search: data.search,
      p_adviser: data.adviser,
      p_min: data.minShowings,
      p_sort: data.sort,
      p_page: data.page,
      p_company: context.scope.companyId as unknown as string,
    });
    if (r.error) throw new Error(r.error.message);
    return showingClientsPage.parse(r.data);
  });
export const listSchedulableClients = createServerFn({ method: "POST" })
  .middleware([requireShowings])
  .handler(async ({ context }) => {
    const { schedulableClients } = await import("@/lib/showings-data.server");
    return schedulableClients(context.userId, context.showingsAll, context.scope);
  });
export const listShowingAgents = createServerFn({ method: "POST" })
  .middleware([requireShowings])
  .handler(async ({ context }) => {
    if (!context.showingsAll) return [];
    const { showingAgents } = await import("@/lib/showings-data.server");
    return showingAgents(context.scope);
  });
export const listShowingActiveProperties = createServerFn({ method: "POST" })
  .middleware([requireShowings])
  .handler(async ({ context }) => {
    const { showingProperties } = await import("@/lib/showings-data.server");
    return showingProperties(context.scope);
  });
export const getClientShowings = createServerFn({ method: "POST" })
  .middleware([requireShowings])
  .inputValidator((v: unknown) => clientShowingsFilters.safeExtend({ userId: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { staffClient, fullDates } = await import("@/lib/showings-data.server");
    const client = await staffClient(data.userId, context.userId, context.showingsAll, context.scope);
    const rows = [];
    for (let start = 0; ; start += 1000) {
      let q = supabaseAdmin.from("showings").select(showingProjection).eq("user_id", data.userId);
      if (context.scope.companyId) q = q.eq("company_id", context.scope.companyId);
      if (data.status !== "all") q = q.eq("status", data.status);
      if (data.dateFrom) q = q.gte("showing_date", data.dateFrom);
      if (data.dateTo) q = q.lte("showing_date", data.dateTo);
      if (data.propertyId !== "all") q = q.eq("property_id", data.propertyId);
      const r = await q
        .order("showing_date", { ascending: data.sort === "asc" })
        .order("time_order", { ascending: data.sort === "asc" })
        .order("id")
        .range(start, start + 999);
      if (r.error) throw new Error(r.error.message);
      rows.push(...r.data);
      if (r.data.length < 1000) break;
    }
    return {
      client,
      rows,
      fullDates: await fullDates(supabaseAdmin, data.userId),
      all: context.showingsAll,
    };
  });
export const createShowingForClient = createServerFn({ method: "POST" })
  .middleware([requireShowings])
  .inputValidator((v: unknown) =>
    scheduleInput
      .extend({ userId: z.uuid(), propertyId: z.uuid(), status: showingStatus.default("pending") })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    assertShowingDate(data.date);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { staffClient } = await import("@/lib/showings-data.server");
    await staffClient(data.userId, context.userId, context.showingsAll, context.scope);
    const { assertPropertyWorkable } = await import("@/lib/company-scope.server");
    await assertPropertyWorkable(context.scope, data.propertyId);
    const r = await supabaseAdmin.rpc("manage_showing_staff", {
      p_actor: context.userId,
      p_action: "create",
      p_data: data,
    });
    if (r.error) throw new Error(r.error.message);
    return r.data;
  });
export const updateShowingStatus = createServerFn({ method: "POST" })
  .middleware([requireShowings])
  .inputValidator((v: unknown) => idInput.extend({ status: showingStatus }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const r = await supabaseAdmin.rpc("manage_showing_staff", {
      p_actor: context.userId,
      p_action: "status",
      p_data: data,
    });
    if (r.error)
      throw Object.assign(new Error(r.error.message), {
        statusCode: r.error.code === "42501" ? 403 : 400,
      });
    return true;
  });
export const rescheduleShowing = createServerFn({ method: "POST" })
  .middleware([requireShowings])
  .inputValidator((v: unknown) => scheduleInput.extend({ id: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    assertShowingDate(data.date);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const r = await supabaseAdmin.rpc("manage_showing_staff", {
      p_actor: context.userId,
      p_action: "reschedule",
      p_data: data,
    });
    if (r.error)
      throw Object.assign(new Error(r.error.message), {
        statusCode: r.error.code === "42501" ? 403 : 400,
      });
    return true;
  });
export const deleteShowing = createServerFn({ method: "POST" })
  .middleware([requireShowings])
  .inputValidator((v: unknown) => idInput.parse(v))
  .handler(async ({ data, context }) => {
    assertShowingDelete(context.showingsAll);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const r = await supabaseAdmin.rpc("manage_showing_staff", {
      p_actor: context.userId,
      p_action: "delete",
      p_data: data,
    });
    if (r.error)
      throw Object.assign(new Error(r.error.message), {
        statusCode: r.error.code === "42501" ? 403 : 400,
      });
    return true;
  });
// ---------- Adviser del cliente desde Showings (permiso 'clients_assign') ----------
const requireShowingsAssign = createMiddleware({ type: "function" })
  .middleware([requireShowings])
  .server(async ({ context, next }) => {
    const assign = await context.supabase.rpc("has_module", {
      _uid: context.userId,
      _module: "clients_assign",
    });
    if (assign.error || !assign.data)
      throw Object.assign(new Error("Access denied"), { statusCode: 403 });
    return next();
  });
export const listAssignableAgents = createServerFn({ method: "POST" })
  .middleware([requireShowingsAssign])
  .handler(async ({ context }) => {
    const { showingAgents } = await import("@/lib/showings-data.server");
    return showingAgents(context.scope);
  });
export const setClientAdviser = createServerFn({ method: "POST" })
  .middleware([requireShowingsAssign])
  .inputValidator((v: unknown) =>
    z.object({ clientId: z.uuid(), agentId: z.uuid().nullable() }).parse(v),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const r = await supabaseAdmin.rpc("set_client_adviser", {
      p_actor: context.userId,
      p_client_id: data.clientId,
      p_agent_id: data.agentId as unknown as string,
      p_company: context.scope.companyId as unknown as string,
    });
    if (r.error)
      throw Object.assign(new Error(r.error.message), {
        statusCode: r.error.code === "42501" ? 403 : 400,
      });
    return true;
  });
