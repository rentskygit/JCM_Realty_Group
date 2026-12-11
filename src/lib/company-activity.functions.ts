import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Trazabilidad de una empresa: todo lo que pasa con SUS propiedades (vistas, showings,
// cambios de etapa de los clientes, aplicaciones y decisiones, y el Audit log de la empresa).
// Super Admin elige la empresa; los miembros solo ven la suya.

export const ACTIVITY_RANGES = {
  "7": "Last 7 days",
  "30": "Last 30 days",
  "90": "Last 90 days",
  "365": "Last 12 months",
  all: "All time",
} as const;
export const activityInput = z.object({
  company: z.uuid().optional().catch(undefined),
  range: z.enum(["7", "30", "90", "365", "all"]).catch("30"),
});
export type ActivityInput = z.infer<typeof activityInput>;

export type ActivityEvent = {
  id: string;
  at: string;
  kind: "showing" | "status" | "application" | "audit";
  title: string;
  detail: string | null;
  property: string | null;
  client: string | null;
  by: string | null;
};

function chunks<T>(items: T[], size = 200) {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
const label = (
  p: { name: string | null; email: string | null } | null | undefined,
  fallback: string,
) => (p ? p.name || p.email || fallback : fallback);
const STAGE: Record<string, string> = {
  new: "New",
  qualified: "Qualified",
  showing: "Showing",
  application: "Application",
  approved: "Approved",
  rejected: "Rejected",
  rented: "Rented",
};

export const getCompanyActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => activityInput.parse(v))
  .handler(async ({ context, data }) => {
    const access = await context.supabase.rpc("has_module", {
      _uid: context.userId,
      _module: "company_activity",
    });
    if (access.data !== true) throw Object.assign(new Error("Access denied"), { statusCode: 403 });
    const { companyScope } = await import("@/lib/company-scope.server");
    const scope = await companyScope(context.userId);
    const companyId = scope.platform ? (data.company ?? scope.companyId) : scope.companyId;
    if (!companyId) return { needsCompany: true as const };

    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const since =
      data.range === "all"
        ? null
        : new Date(Date.now() - Number(data.range) * 86_400_000).toISOString();

    const [company, props] = await Promise.all([
      db
        .from("companies")
        .select("id,name,type,status,is_operator")
        .eq("id", companyId)
        .maybeSingle(),
      db
        .from("properties")
        .select("id,address,unit_type,city,status,views_count")
        .eq("company_id", companyId),
    ]);
    if (company.error || props.error) throw new Error("Couldn't load the company activity.");
    if (!company.data) throw new Error("Company not found.");
    const properties = props.data ?? [];
    const ids = properties.map((p) => p.id);
    const propLabel = new Map(properties.map((p) => [p.id, `${p.address} — ${p.unit_type}`]));

    const views: { property_id: string; user_id: string | null; viewed_at: string | null }[] = [];
    const showings: {
      id: string;
      user_id: string;
      property_id: string;
      status: string;
      showing_date: string;
      showing_time: string;
      created_at: string | null;
    }[] = [];
    const events: {
      id: string;
      client_id: string;
      status: string;
      property_id: string | null;
      changed_by: string | null;
      created_at: string;
    }[] = [];
    for (const part of chunks(ids)) {
      let v = db
        .from("property_views")
        .select("property_id,user_id,viewed_at")
        .in("property_id", part);
      let sh = db
        .from("showings")
        .select("id,user_id,property_id,status,showing_date,showing_time,created_at")
        .in("property_id", part);
      let e = db
        .from("client_status_events")
        .select("id,client_id,status,property_id,changed_by,created_at")
        .in("property_id", part);
      if (since) {
        v = v.gte("viewed_at", since);
        sh = sh.gte("created_at", since);
        e = e.gte("created_at", since);
      }
      const [vr, sr, er] = await Promise.all([
        v.limit(10000),
        sh.order("created_at", { ascending: false }).limit(2000),
        e.order("created_at", { ascending: false }).limit(2000),
      ]);
      if (vr.error || sr.error || er.error) throw new Error("Couldn't load the company activity.");
      views.push(...vr.data);
      showings.push(...sr.data);
      events.push(...er.data);
    }
    let apps = db
      .from("property_applications")
      .select("id,client_id,property_id,status,sent_at,decided_at,owner_note,sent_by,decided_by")
      .eq("company_id", companyId);
    let audit = db
      .from("audit_log")
      .select("id,actor_id,action,entity,entity_id,details,created_at")
      .eq("company_id", companyId);
    if (since) {
      apps = apps.gte("sent_at", since);
      audit = audit.gte("created_at", since);
    }
    const [ar, au] = await Promise.all([
      apps.order("sent_at", { ascending: false }).limit(2000),
      audit.order("created_at", { ascending: false }).limit(500),
    ]);
    if (ar.error && ar.error.code !== "42P01" && ar.error.code !== "PGRST205")
      throw new Error("Couldn't load the company activity.");
    const applications = ar.data ?? [];
    const auditRows = au.data ?? [];

    // Nombres de clientes y del personal que aparecen en la actividad
    const people = new Set<string>();
    for (const r of views) if (r.user_id) people.add(r.user_id);
    for (const r of showings) people.add(r.user_id);
    for (const r of events) {
      people.add(r.client_id);
      if (r.changed_by) people.add(r.changed_by);
    }
    for (const r of applications) {
      people.add(r.client_id);
      if (r.sent_by) people.add(r.sent_by);
      if (r.decided_by) people.add(r.decided_by);
    }
    for (const r of auditRows) if (r.actor_id) people.add(r.actor_id);
    const profiles = new Map<
      string,
      { name: string | null; email: string | null; phone: string | null }
    >();
    for (const part of chunks([...people])) {
      const r = await db.from("profiles").select("id,name,email,phone").in("id", part);
      for (const p of r.data ?? []) profiles.set(p.id, p);
    }
    const clientRoles = new Set<string>();
    for (const part of chunks([...people])) {
      const r = await db
        .from("user_roles")
        .select("user_id")
        .eq("role", "client")
        .in("user_id", part);
      for (const p of r.data ?? []) clientRoles.add(p.user_id);
    }
    const who = (id: string | null, fallback = "Automatic") =>
      id ? label(profiles.get(id), "User") : fallback;

    // Línea de tiempo
    const timeline: ActivityEvent[] = [];
    for (const s of showings)
      timeline.push({
        id: `s-${s.id}`,
        at: s.created_at ?? s.showing_date,
        kind: "showing",
        title: `Showing ${s.status}`,
        detail: `${s.showing_date} · ${s.showing_time}`,
        property: propLabel.get(s.property_id) ?? null,
        client: who(s.user_id, "Client"),
        by: null,
      });
    for (const e of events)
      timeline.push({
        id: `e-${e.id}`,
        at: e.created_at,
        kind: "status",
        title: `Client moved to ${STAGE[e.status] ?? e.status}`,
        detail: null,
        property: e.property_id ? (propLabel.get(e.property_id) ?? null) : null,
        client: who(e.client_id, "Client"),
        by: who(e.changed_by),
      });
    for (const a of applications) {
      timeline.push({
        id: `a-${a.id}`,
        at: a.sent_at,
        kind: "application",
        title: "Application sent to the owner",
        detail: null,
        property: propLabel.get(a.property_id) ?? null,
        client: who(a.client_id, "Client"),
        by: who(a.sent_by, "JCM"),
      });
      if (a.decided_at && (a.status === "approved" || a.status === "rejected"))
        timeline.push({
          id: `d-${a.id}`,
          at: a.decided_at,
          kind: "application",
          title: a.status === "approved" ? "Application approved" : "Application rejected",
          detail: a.owner_note,
          property: propLabel.get(a.property_id) ?? null,
          client: who(a.client_id, "Client"),
          by: who(a.decided_by, "Owner"),
        });
    }
    const covered = new Set([
      "application.sent",
      "application.approved",
      "application.rejected",
      "client.status",
    ]);
    for (const r of auditRows) {
      if (covered.has(r.action)) continue;
      const details = (
        r.details && typeof r.details === "object" && !Array.isArray(r.details) ? r.details : {}
      ) as Record<string, unknown>;
      const propertyId =
        r.entity === "property"
          ? r.entity_id
          : typeof details["property_id"] === "string"
            ? details["property_id"]
            : null;
      timeline.push({
        id: `l-${r.id}`,
        at: r.created_at,
        kind: "audit",
        title: r.action.replace(/[._]/g, " "),
        detail: null,
        property: propertyId ? (propLabel.get(propertyId) ?? null) : null,
        client: null,
        by: who(r.actor_id, "System"),
      });
    }
    timeline.sort((a, b) => b.at.localeCompare(a.at));

    // Clientes que interactuaron con las propiedades
    type ClientRow = {
      id: string;
      name: string;
      email: string | null;
      phone: string | null;
      views: number;
      showings: number;
      lastActivity: string;
      properties: Set<string>;
      stage: string | null;
      application: string | null;
    };
    const clients = new Map<string, ClientRow>();
    const touch = (id: string | null, at: string | null, propertyId: string | null) => {
      if (!id || !clientRoles.has(id)) return null;
      let row = clients.get(id);
      if (!row) {
        const p = profiles.get(id);
        row = {
          id,
          name: label(p, "Client"),
          email: p?.email ?? null,
          phone: p?.phone ?? null,
          views: 0,
          showings: 0,
          lastActivity: at ?? "",
          properties: new Set(),
          stage: null,
          application: null,
        };
        clients.set(id, row);
      }
      if (at && at > row.lastActivity) row.lastActivity = at;
      if (propertyId && propLabel.has(propertyId)) row.properties.add(propLabel.get(propertyId)!);
      return row;
    };
    for (const v of views) {
      const row = touch(v.user_id, v.viewed_at, v.property_id);
      if (row) row.views += 1;
    }
    for (const s of showings) {
      const row = touch(s.user_id, s.created_at, s.property_id);
      if (row) row.showings += 1;
    }
    for (const e of [...events].reverse()) {
      const row = touch(e.client_id, e.created_at, e.property_id);
      if (row) row.stage = e.status;
    }
    for (const a of [...applications].reverse()) {
      const row = touch(a.client_id, a.decided_at ?? a.sent_at, a.property_id);
      if (row) row.application = a.status;
    }

    const perProperty = properties
      .map((p) => ({
        id: p.id,
        label: `${p.address} — ${p.unit_type}`,
        city: p.city,
        status: p.status,
        totalViews: p.views_count ?? 0,
        views: views.filter((v) => v.property_id === p.id).length,
        showings: showings.filter((s) => s.property_id === p.id).length,
        applications: applications.filter((a) => a.property_id === p.id).length,
        approved: applications.some((a) => a.property_id === p.id && a.status === "approved"),
      }))
      .sort((a, b) => b.views + b.showings * 5 - (a.views + a.showings * 5));

    return {
      needsCompany: false as const,
      company: company.data,
      kpis: {
        properties: properties.length,
        active: properties.filter((p) => p.status === "active").length,
        rented: properties.filter((p) => p.status === "rented").length,
        views: views.length,
        showings: showings.length,
        completedShowings: showings.filter((s) => s.status === "completed").length,
        clients: clients.size,
        applications: applications.length,
        pending: applications.filter((a) => a.status === "sent").length,
        approved: applications.filter((a) => a.status === "approved").length,
        rejected: applications.filter((a) => a.status === "rejected").length,
      },
      properties: perProperty,
      clients: [...clients.values()]
        .map((c) => ({ ...c, properties: [...c.properties] }))
        .sort((a, b) => b.lastActivity.localeCompare(a.lastActivity)),
      timeline: timeline.slice(0, 300),
      truncated: timeline.length > 300,
    };
  });
