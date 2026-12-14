// API: showings. Mismas reglas que el módulo de showings (franjas de 30 min, permisos del dueño).
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { SHOWING_TIMES } from "@/lib/forms/qualification-schema";
import { assertShowingDate, scheduleInput, showingStatus } from "@/lib/showings";
import {
  ApiError,
  dbError,
  hasModule,
  mediaUrl,
  notFound,
  pageParams,
  paged,
  uuid,
  type ApiContext,
} from "./core.server";

const projection =
  "id,user_id,property_id,showing_date,showing_time,status,created_at,client:profiles!showings_user_id_fkey(name,email),property:properties(address,unit_type,city,slug,property_images(image_path,is_primary,sort_order))";
type Row = {
  id: string;
  user_id: string;
  property_id: string;
  showing_date: string;
  showing_time: string;
  status: string;
  created_at: string;
  client: { name: string | null; email: string | null } | null;
  property: {
    address: string;
    unit_type: string;
    city: string | null;
    slug: string;
    property_images:
      | { image_path: string; is_primary: boolean | null; sort_order: number | null }[]
      | null;
  } | null;
};
function out(r: Row) {
  const photos = [...(r.property?.property_images ?? [])].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
  );
  return {
    id: r.id,
    clientId: r.user_id,
    client: r.client ? r.client.name || r.client.email : null,
    propertyId: r.property_id,
    property: r.property
      ? `${r.property.address} — ${r.property.unit_type}${r.property.city ? `, ${r.property.city}` : ""}`
      : null,
    propertyImage: mediaUrl((photos.find((p) => p.is_primary) ?? photos[0])?.image_path),
    date: r.showing_date,
    time: r.showing_time,
    status: r.status,
    createdAt: r.created_at,
  };
}

// Sin "Showings All", el dueño solo ve los clientes que tiene asignados (igual que en el panel)
async function visibleClientIds(ctx: ApiContext): Promise<string[] | null> {
  if (await hasModule(ctx, "showings_all")) return null;
  const r = await supabaseAdmin
    .from("company_clients")
    .select("client_id")
    .eq("company_id", ctx.companyId)
    .eq("assigned_adviser_id", ctx.actor);
  if (r.error) throw dbError(r.error);
  return r.data.map((x) => x.client_id);
}

export async function listShowings(ctx: ApiContext) {
  const { page, limit, from, to } = pageParams(ctx.query);
  let q = supabaseAdmin
    .from("showings")
    .select(projection, { count: "exact" })
    .eq("company_id", ctx.companyId);
  const allowed = await visibleClientIds(ctx);
  if (allowed) {
    if (!allowed.length) return paged([], 0, page, limit);
    q = q.in("user_id", allowed);
  }
  const status = ctx.query.get("status");
  if (status) q = q.eq("status", showingStatus.parse(status));
  const clientId = ctx.query.get("clientId");
  if (clientId) q = q.eq("user_id", uuid.parse(clientId));
  const propertyId = ctx.query.get("propertyId");
  if (propertyId) q = q.eq("property_id", uuid.parse(propertyId));
  const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use dates as YYYY-MM-DD.");
  const dateFrom = ctx.query.get("dateFrom");
  const dateTo = ctx.query.get("dateTo");
  if (dateFrom) q = q.gte("showing_date", day.parse(dateFrom));
  if (dateTo) q = q.lte("showing_date", day.parse(dateTo));
  const asc = ctx.query.get("sort") !== "desc";
  const r = await q
    .order("showing_date", { ascending: asc })
    .order("time_order", { ascending: asc })
    .order("id")
    .range(from, to);
  if (r.error) throw dbError(r.error);
  return paged((r.data as unknown as Row[]).map(out), r.count ?? 0, page, limit);
}

async function ownShowing(ctx: ApiContext, id: string) {
  uuid.parse(id);
  const r = await supabaseAdmin
    .from("showings")
    .select(`${projection},company_id`)
    .eq("id", id)
    .maybeSingle();
  if (r.error) throw dbError(r.error);
  const row = r.data as unknown as (Row & { company_id: string }) | null;
  if (!row || row.company_id !== ctx.companyId) throw notFound("Showing");
  const allowed = await visibleClientIds(ctx);
  if (allowed && !allowed.includes(row.user_id)) throw notFound("Showing");
  return row;
}
export async function getShowing(ctx: ApiContext, id: string) {
  return { data: out(await ownShowing(ctx, id)) };
}

export async function createShowing(ctx: ApiContext, body: unknown) {
  const input = scheduleInput
    .extend({ clientId: uuid, propertyId: uuid, status: showingStatus.default("pending") })
    .parse(body);
  assertShowingDate(input.date);
  const { staffClient } = await import("@/lib/showings-data.server");
  const { assertPropertyWorkable } = await import("@/lib/company-scope.server");
  await staffClient(input.clientId, ctx.actor, await hasModule(ctx, "showings_all"), ctx.scope);
  await assertPropertyWorkable(ctx.scope, input.propertyId);
  const r = await supabaseAdmin.rpc("manage_showing_staff", {
    p_actor: ctx.actor,
    p_action: "create",
    p_data: {
      userId: input.clientId,
      propertyId: input.propertyId,
      date: input.date,
      time: input.time,
      status: input.status,
    },
  });
  if (r.error) throw dbError(r.error);
  return { status: 201, body: await getShowing(ctx, String(r.data)) };
}

// Cambiar estado y/o reprogramar
export async function updateShowing(ctx: ApiContext, id: string, body: unknown) {
  await ownShowing(ctx, id);
  const input = z
    .object({
      status: showingStatus.optional(),
      date: z.string().optional(),
      time: z.string().optional(),
    })
    .refine((v) => v.status || v.date || v.time, "Send status, or date and time.")
    .refine((v) => !v.date === !v.time, "Send date and time together to reschedule.")
    .parse(body);
  if (input.date && input.time) {
    const slot = scheduleInput.parse({ date: input.date, time: input.time });
    assertShowingDate(slot.date);
    const r = await supabaseAdmin.rpc("manage_showing_staff", {
      p_actor: ctx.actor,
      p_action: "reschedule",
      p_data: { id, date: slot.date, time: slot.time },
    });
    if (r.error) throw dbError(r.error);
  }
  if (input.status) {
    const r = await supabaseAdmin.rpc("manage_showing_staff", {
      p_actor: ctx.actor,
      p_action: "status",
      p_data: { id, status: input.status },
    });
    if (r.error) throw dbError(r.error);
  }
  return getShowing(ctx, id);
}

export async function deleteShowing(ctx: ApiContext, id: string) {
  await ownShowing(ctx, id);
  if (!(await hasModule(ctx, "showings_all")))
    throw new ApiError(403, "forbidden", 'Deleting showings needs the "showings_all" module.');
  const r = await supabaseAdmin.rpc("manage_showing_staff", {
    p_actor: ctx.actor,
    p_action: "delete",
    p_data: { id },
  });
  if (r.error) throw dbError(r.error);
  return { status: 204 as const };
}

export function listShowingTimes() {
  return { data: SHOWING_TIMES };
}
