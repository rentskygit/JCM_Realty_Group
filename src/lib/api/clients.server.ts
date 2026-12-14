// API: clientes, qualifications, applications y revisión de applications del dueño.
// Usa las mismas funciones de la base de datos que el panel, actuando como el dueño.
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { clientPage, clientsFilters } from "@/lib/clients";
import {
  qualificationDataInput,
  serverToday,
  validatedQualification,
} from "@/lib/qualification-validation";
import {
  applicationDataInput,
  applicationServerToday,
  validatedApplication,
} from "@/lib/application-validation";
import {
  badRequest,
  dbError,
  notFound,
  pageParams,
  paged,
  queryObject,
  uuid,
  type ApiContext,
} from "./core.server";

const CLIENT_STATUSES = [
  "new",
  "qualified",
  "showing",
  "application",
  "approved",
  "rejected",
  "disqualified",
  "rented",
] as const;
const one = <T>(v: T | T[] | null | undefined) => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
const searchText = (v: string | null) =>
  (v ?? "")
    .replace(/[^\p{L}\p{N}@+\s_.-]/gu, " ")
    .replace(/[_%]/g, " ")
    .trim()
    .slice(0, 100);

async function assertClient(ctx: ApiContext, clientId: string) {
  uuid.parse(clientId);
  const { clientInScope } = await import("@/lib/company-scope.server");
  if (!(await clientInScope(ctx.scope, clientId))) throw notFound("Client");
}

// ---------- Clientes ----------
export async function listClients(ctx: ApiContext) {
  const filters = clientsFilters.parse(queryObject(ctx.query));
  const { page, ...rest } = filters;
  const r = await supabaseAdmin.rpc("list_clients_page_v2", {
    p_actor: ctx.actor,
    p_filters: rest,
    p_page: page,
    p_company: ctx.companyId,
  });
  if (r.error) throw dbError(r.error);
  const result = clientPage.parse(r.data);
  return {
    data: result.rows,
    meta: {
      page,
      limit: 20,
      total: result.total,
      pages: Math.max(1, Math.ceil(result.total / 20)),
    },
  };
}

export async function getClient(ctx: ApiContext, id: string) {
  await assertClient(ctx, id);
  const [profile, link, pipeline, qualification, application] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("id,name,email,phone,created_at")
      .eq("id", id)
      .maybeSingle(),
    supabaseAdmin
      .from("company_clients")
      .select("assigned_adviser_id,property_of_interest_id")
      .eq("company_id", ctx.companyId)
      .eq("client_id", id)
      .maybeSingle(),
    supabaseAdmin
      .from("client_pipeline")
      .select("status,rented_property_id,updated_at")
      .eq("company_id", ctx.companyId)
      .eq("client_id", id)
      .maybeSingle(),
    supabaseAdmin.from("qualifications").select("id").eq("user_id", id).limit(1).maybeSingle(),
    supabaseAdmin.from("applications").select("id").eq("user_id", id).limit(1).maybeSingle(),
  ]);
  if (profile.error) throw dbError(profile.error);
  if (!profile.data) throw notFound("Client");
  return {
    data: {
      id: profile.data.id,
      name: profile.data.name,
      email: profile.data.email,
      phone: profile.data.phone,
      registeredAt: profile.data.created_at,
      status: pipeline.data?.status ?? "new",
      statusUpdatedAt: pipeline.data?.updated_at ?? null,
      rentedPropertyId: pipeline.data?.rented_property_id ?? null,
      assignedAgentId: link.data?.assigned_adviser_id ?? null,
      propertyOfInterestId: link.data?.property_of_interest_id ?? null,
      qualificationId: qualification.data?.id ?? null,
      applicationId: application.data?.id ?? null,
    },
  };
}

export async function getClientStatusHistory(ctx: ApiContext, id: string) {
  await assertClient(ctx, id);
  const r = await supabaseAdmin
    .from("client_status_events")
    .select(
      "id,status,created_at,property_id,actor:profiles!client_status_events_changed_by_fkey(name,email)",
    )
    .eq("client_id", id)
    .eq("company_id", ctx.companyId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (r.error) throw dbError(r.error);
  return {
    data: r.data.map((e) => {
      const actor = one(e.actor);
      return {
        id: e.id,
        status: e.status,
        propertyId: e.property_id,
        changedAt: e.created_at,
        changedBy: actor ? actor.name || actor.email : null,
      };
    }),
  };
}

export async function setClientStatus(ctx: ApiContext, id: string, body: unknown) {
  await assertClient(ctx, id);
  const input = z
    .object({ status: z.enum(CLIENT_STATUSES), propertyId: uuid.nullable().optional() })
    .refine((d) => d.status !== "rented" || d.propertyId, {
      path: ["propertyId"],
      message: "Send the propertyId that was rented.",
    })
    .parse(body);
  const r = await supabaseAdmin.rpc("set_client_status", {
    p_actor: ctx.actor,
    p_client_id: id,
    p_status: input.status,
    p_property_id: (input.status === "rented"
      ? (input.propertyId ?? null)
      : null) as unknown as string,
    p_company: ctx.companyId,
  });
  if (r.error) throw dbError(r.error);
  return getClient(ctx, id);
}

export async function setClientAssignment(ctx: ApiContext, id: string, body: unknown) {
  await assertClient(ctx, id);
  const input = z
    .object({ agentId: uuid.nullable(), propertyOfInterestId: uuid.nullable() })
    .parse(body);
  const r = await supabaseAdmin.rpc("assign_client", {
    p_actor: ctx.actor,
    p_client_id: id,
    p_agent_id: input.agentId as unknown as string,
    p_property_id: input.propertyOfInterestId as unknown as string,
    p_company: ctx.companyId,
  });
  if (r.error) throw dbError(r.error);
  return getClient(ctx, id);
}

export async function listAgents(ctx: ApiContext) {
  const { readClientAgents } = await import("@/lib/clients-options.server");
  const agents = await readClientAgents(ctx.scope);
  return { data: agents.map((a) => ({ id: a.id, name: a.name, email: a.email, roles: a.roles })) };
}

export async function listClientNotes(ctx: ApiContext, id: string) {
  await assertClient(ctx, id);
  const r = await supabaseAdmin
    .from("client_notes")
    .select("id,body,created_at,author:profiles!client_notes_author_id_fkey(name,email)")
    .eq("client_id", id)
    .eq("company_id", ctx.companyId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (r.error) throw dbError(r.error);
  return {
    data: r.data.map((n) => {
      const author = one(n.author);
      return {
        id: n.id,
        body: n.body,
        createdAt: n.created_at,
        author: author ? author.name || author.email : null,
      };
    }),
  };
}

export async function addClientNote(ctx: ApiContext, id: string, body: unknown) {
  await assertClient(ctx, id);
  const input = z
    .object({ body: z.string().trim().min(1, "Write the note.").max(2000) })
    .parse(body);
  const r = await supabaseAdmin
    .from("client_notes")
    .insert({ client_id: id, author_id: ctx.actor, body: input.body, company_id: ctx.companyId })
    .select("id,body,created_at")
    .single();
  if (r.error) throw dbError(r.error);
  return {
    status: 201,
    body: { data: { id: r.data.id, body: r.data.body, createdAt: r.data.created_at } },
  };
}

// ---------- Qualifications ----------
const qualProjection =
  "id,user_id,company_id,data,created_at,submitted_at,updated_at,applicant:profiles!qualifications_user_id_fkey(name,email)";
type QualRow = {
  id: string;
  user_id: string | null;
  company_id: string | null;
  data: unknown;
  created_at: string;
  submitted_at: string | null;
  updated_at: string | null;
  applicant:
    | { name: string | null; email: string | null }
    | { name: string | null; email: string | null }[]
    | null;
};
function qualOut(q: QualRow) {
  const data = (q.data && typeof q.data === "object" ? q.data : {}) as Record<string, unknown>;
  const applicant = one(q.applicant);
  return {
    id: q.id,
    clientId: q.user_id,
    walkIn: !q.user_id,
    type: data["has_voucher"] === true ? "voucher" : "standard",
    applicant:
      applicant?.name ?? ([data["name"], data["last_name"]].filter(Boolean).join(" ") || null),
    email: applicant?.email ?? (typeof data["email"] === "string" ? data["email"] : null),
    submittedAt: q.submitted_at ?? q.created_at,
    updatedAt: q.updated_at,
    answers: data,
  };
}
async function scopedQuery(ctx: ApiContext) {
  const { scopeClientIds } = await import("@/lib/company-scope.server");
  const linked = (await scopeClientIds(ctx.scope)) ?? [];
  const walkIns = `and(user_id.is.null,company_id.eq.${ctx.companyId})`;
  return linked.length ? `user_id.in.(${linked.join(",")}),${walkIns}` : walkIns;
}

export async function listQualifications(ctx: ApiContext) {
  const { page, limit, from, to } = pageParams(ctx.query);
  let q = supabaseAdmin
    .from("qualifications")
    .select(qualProjection, { count: "exact" })
    .or(await scopedQuery(ctx))
    .order("updated_at", { ascending: false })
    .order("id");
  const type = ctx.query.get("type");
  if (type === "voucher") q = q.eq("data->>has_voucher", "true");
  else if (type === "standard") q = q.or("data->>has_voucher.neq.true,data->>has_voucher.is.null");
  else if (type === "walkin") q = q.is("user_id", null);
  else if (type) throw badRequest("type must be voucher, standard or walkin.");
  const clientId = ctx.query.get("clientId");
  if (clientId) q = q.eq("user_id", uuid.parse(clientId));
  const search = searchText(ctx.query.get("search"));
  if (search)
    q = q.or(
      ["name", "last_name", "email", "phone"].map((k) => `data->>${k}.ilike.%${search}%`).join(","),
    );
  const since = ctx.query.get("updatedSince");
  if (since) {
    if (Number.isNaN(Date.parse(since)))
      throw badRequest("updatedSince must be a date (ISO 8601).");
    q = q.gte("updated_at", new Date(since).toISOString());
  }
  const r = await q.range(from, to);
  if (r.error) throw dbError(r.error);
  return paged((r.data as unknown as QualRow[]).map(qualOut), r.count ?? 0, page, limit);
}

async function ownQualification(ctx: ApiContext, id: string) {
  uuid.parse(id);
  const r = await supabaseAdmin
    .from("qualifications")
    .select(qualProjection)
    .eq("id", id)
    .maybeSingle();
  if (r.error) throw dbError(r.error);
  const row = r.data as unknown as QualRow | null;
  if (!row) throw notFound("Qualification");
  const { clientInScope } = await import("@/lib/company-scope.server");
  const visible = row.user_id
    ? await clientInScope(ctx.scope, row.user_id)
    : row.company_id === ctx.companyId;
  if (!visible) throw notFound("Qualification");
  return row;
}
export async function getQualification(ctx: ApiContext, id: string) {
  return { data: qualOut(await ownQualification(ctx, id)) };
}

async function afterQualificationSave(id: string, userId: string | null) {
  if (userId) await supabaseAdmin.from("qualification_drafts").delete().eq("user_id", userId);
  try {
    const { pushQualification } = await import("@/lib/airtable-qualifications.server");
    await pushQualification(id);
  } catch (error) {
    console.error("[api] qualification airtable push failed:", error);
  }
}

export async function createQualification(ctx: ApiContext, body: unknown) {
  const input = z
    .object({ clientId: uuid.nullable().optional(), answers: qualificationDataInput })
    .parse(body);
  const clientId = input.clientId ?? null;
  if (clientId) await assertClient(ctx, clientId);
  const payload = validatedQualification(input.answers, serverToday()) as Exclude<Json, null>;
  const r = await supabaseAdmin.rpc("save_staff_qualification", {
    p_actor: ctx.actor,
    p_id: null as unknown as string,
    p_user_id: clientId as unknown as string,
    p_data: payload,
    p_company: ctx.companyId,
    p_confirm_overwrite: false,
  });
  if (r.error) throw dbError(r.error);
  await afterQualificationSave(String(r.data), clientId);
  return { status: 201, body: await getQualification(ctx, String(r.data)) };
}

export async function updateQualification(
  ctx: ApiContext,
  id: string,
  body: unknown,
  replace: boolean,
) {
  const current = await ownQualification(ctx, id);
  const input = z
    .object({
      answers: z.record(z.string(), z.unknown()),
      clientId: uuid.nullable().optional(),
      confirmOverwrite: z.boolean().optional(),
    })
    .parse(body);
  // PATCH cambia solo las respuestas enviadas; PUT reemplaza todas
  const base = replace ? {} : ((current.data ?? {}) as Record<string, unknown>);
  const answers = qualificationDataInput.parse({ ...base, ...input.answers });
  const clientId = input.clientId === undefined ? current.user_id : input.clientId;
  if (clientId) await assertClient(ctx, clientId);
  const payload = validatedQualification(answers, serverToday()) as Exclude<Json, null>;
  const r = await supabaseAdmin.rpc("save_staff_qualification", {
    p_actor: ctx.actor,
    p_id: id,
    p_user_id: clientId as unknown as string,
    p_data: payload,
    p_company: ctx.companyId,
    p_confirm_overwrite: input.confirmOverwrite ?? false,
  });
  if (r.error) throw dbError(r.error);
  await afterQualificationSave(String(r.data), clientId);
  return getQualification(ctx, String(r.data));
}

// ---------- Applications ----------
const appProjection =
  "id,user_id,data,created_at,submitted_at,updated_at,applicant:profiles!applications_user_id_fkey(name,email)";
type AppRow = Omit<QualRow, "company_id">;
function appOut(a: AppRow) {
  const data = (a.data && typeof a.data === "object" ? a.data : {}) as Record<string, unknown>;
  const applicant = one(a.applicant);
  return {
    id: a.id,
    clientId: a.user_id,
    applicantType: typeof data["applicant_type"] === "string" ? data["applicant_type"] : null,
    applicant: applicant?.name ?? null,
    email: applicant?.email ?? null,
    submittedAt: a.submitted_at ?? a.created_at,
    updatedAt: a.updated_at,
    answers: data,
  };
}
export async function listApplications(ctx: ApiContext) {
  const { page, limit, from, to } = pageParams(ctx.query);
  const { scopeClientIds } = await import("@/lib/company-scope.server");
  const linked = (await scopeClientIds(ctx.scope)) ?? [];
  if (!linked.length) return paged([], 0, page, limit);
  let q = supabaseAdmin
    .from("applications")
    .select(appProjection, { count: "exact" })
    .in("user_id", linked)
    .order("updated_at", { ascending: false })
    .order("id");
  const clientId = ctx.query.get("clientId");
  if (clientId) q = q.eq("user_id", uuid.parse(clientId));
  const search = searchText(ctx.query.get("search"));
  if (search)
    q = q.or(
      ["legal_first_name", "last_name", "email", "phone"]
        .map((k) => `data->>${k}.ilike.%${search}%`)
        .join(","),
    );
  const r = await q.range(from, to);
  if (r.error) throw dbError(r.error);
  return paged((r.data as unknown as AppRow[]).map(appOut), r.count ?? 0, page, limit);
}
async function ownApplication(ctx: ApiContext, id: string) {
  uuid.parse(id);
  const r = await supabaseAdmin
    .from("applications")
    .select(appProjection)
    .eq("id", id)
    .maybeSingle();
  if (r.error) throw dbError(r.error);
  const row = r.data as unknown as AppRow | null;
  const { clientInScope } = await import("@/lib/company-scope.server");
  if (!row?.user_id || !(await clientInScope(ctx.scope, row.user_id)))
    throw notFound("Application");
  return row;
}
export async function getApplication(ctx: ApiContext, id: string) {
  return { data: appOut(await ownApplication(ctx, id)) };
}
export async function createApplication(ctx: ApiContext, body: unknown) {
  const input = z.object({ clientId: uuid, answers: applicationDataInput }).parse(body);
  await assertClient(ctx, input.clientId);
  const payload = validatedApplication(input.answers, applicationServerToday()) as Exclude<
    Json,
    null
  >;
  const r = await supabaseAdmin.rpc("save_staff_application", {
    p_actor: ctx.actor,
    p_id: null as unknown as string,
    p_user_id: input.clientId,
    p_data: payload,
    p_company: ctx.companyId,
  });
  if (r.error) throw dbError(r.error);
  return { status: 201, body: await getApplication(ctx, String(r.data)) };
}
export async function updateApplication(
  ctx: ApiContext,
  id: string,
  body: unknown,
  replace: boolean,
) {
  const current = await ownApplication(ctx, id);
  const input = z.object({ answers: z.record(z.string(), z.unknown()) }).parse(body);
  const base = replace ? {} : ((current.data ?? {}) as Record<string, unknown>);
  const answers = applicationDataInput.parse({ ...base, ...input.answers });
  const payload = validatedApplication(answers, applicationServerToday()) as Exclude<Json, null>;
  const r = await supabaseAdmin.rpc("save_staff_application", {
    p_actor: ctx.actor,
    p_id: id,
    p_user_id: null as unknown as string,
    p_data: payload,
    p_company: ctx.companyId,
  });
  if (r.error) throw dbError(r.error);
  return getApplication(ctx, String(r.data));
}

// ---------- Envío de applications al dueño de una propiedad (equipo de JCM) ----------
export async function listClientPropertyApplications(ctx: ApiContext, clientId: string) {
  await assertClient(ctx, clientId);
  const { REVIEW_PROJECTION, shapeReview } = await import("@/lib/owner-reviews.functions");
  const r = await supabaseAdmin
    .from("property_applications")
    .select(REVIEW_PROJECTION)
    .eq("client_id", clientId)
    .order("sent_at", { ascending: false });
  if (r.error) throw dbError(r.error);
  return { data: (r.data as unknown as Parameters<typeof shapeReview>[0][]).map(shapeReview) };
}
export async function sendPropertyApplication(ctx: ApiContext, body: unknown) {
  const input = z
    .object({ clientId: uuid, propertyId: uuid, note: z.string().trim().max(2000).default("") })
    .parse(body);
  await assertClient(ctx, input.clientId);
  const { assertPropertyWorkable } = await import("@/lib/company-scope.server");
  await assertPropertyWorkable(ctx.scope, input.propertyId);
  const r = await supabaseAdmin.rpc("send_property_application", {
    p_actor: ctx.actor,
    p_client: input.clientId,
    p_property: input.propertyId,
    p_note: input.note,
  });
  if (r.error) throw dbError(r.error);
  return { status: 201, body: { data: { id: r.data as string } } };
}
export async function withdrawPropertyApplication(ctx: ApiContext, id: string) {
  uuid.parse(id);
  const row = await supabaseAdmin
    .from("property_applications")
    .select("client_id")
    .eq("id", id)
    .maybeSingle();
  if (!row.data) throw notFound("Property application");
  await assertClient(ctx, row.data.client_id);
  const r = await supabaseAdmin.rpc("withdraw_property_application", {
    p_actor: ctx.actor,
    p_id: id,
  });
  if (r.error) throw dbError(r.error);
  return { data: { id, status: "withdrawn" } };
}

// ---------- Revisión del dueño (applications enviadas a sus propiedades) ----------
export async function listOwnerReviews(ctx: ApiContext) {
  const status = ctx.query.get("status") ?? "all";
  if (!["sent", "approved", "rejected", "withdrawn", "all"].includes(status))
    throw badRequest("status must be sent, approved, rejected, withdrawn or all.");
  const { REVIEW_PROJECTION, shapeReview } = await import("@/lib/owner-reviews.functions");
  const { page, limit, from, to } = pageParams(ctx.query);
  let q = supabaseAdmin
    .from("property_applications")
    .select(REVIEW_PROJECTION, { count: "exact" })
    .eq("company_id", ctx.companyId)
    .order("sent_at", { ascending: false });
  if (status !== "all") q = q.eq("status", status);
  const r = await q.range(from, to);
  if (r.error) throw dbError(r.error);
  return paged(
    (r.data as unknown as Parameters<typeof shapeReview>[0][]).map(shapeReview),
    r.count ?? 0,
    page,
    limit,
  );
}
export async function getOwnerReview(ctx: ApiContext, id: string) {
  uuid.parse(id);
  const { REVIEW_PROJECTION, shapeReview } = await import("@/lib/owner-reviews.functions");
  const r = await supabaseAdmin
    .from("property_applications")
    .select(REVIEW_PROJECTION)
    .eq("id", id)
    .maybeSingle();
  if (r.error) throw dbError(r.error);
  const row = r.data as unknown as Parameters<typeof shapeReview>[0] | null;
  if (!row || row.company_id !== ctx.companyId) throw notFound("Application review");
  const application = await supabaseAdmin
    .from("applications")
    .select("id,data,submitted_at,updated_at")
    .eq(row.application_id ? "id" : "user_id", row.application_id ?? row.client_id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return { data: { ...shapeReview(row), application: application.data ?? null } };
}
export async function decideOwnerReview(ctx: ApiContext, id: string, body: unknown) {
  uuid.parse(id);
  const input = z
    .object({
      decision: z.enum(["approved", "rejected"]),
      note: z.string().trim().max(2000).default(""),
    })
    .refine((v) => v.decision === "approved" || v.note.length >= 3, {
      path: ["note"],
      message: "Write the reason for the rejection.",
    })
    .parse(body);
  const row = await supabaseAdmin
    .from("property_applications")
    .select("company_id")
    .eq("id", id)
    .maybeSingle();
  if (!row.data || row.data.company_id !== ctx.companyId) throw notFound("Application review");
  const r = await supabaseAdmin.rpc("decide_property_application", {
    p_actor: ctx.actor,
    p_id: id,
    p_decision: input.decision,
    p_note: input.note,
  });
  if (r.error) throw dbError(r.error);
  return getOwnerReview(ctx, id);
}
