import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  REPORT_KEYS,
  bucketize,
  countBy,
  reportInput,
  titleCase,
  type ReportKey,
  type ReportSection,
} from "@/lib/dashboard";

// Reporte del dashboard: solo se calculan las secciones de módulos que el usuario tiene.

function once<T>(fn: () => Promise<T>) {
  let promise: Promise<T> | null = null;
  return () => (promise ??= fn());
}

async function db() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

// Lee todas las filas (en bloques de 1000) hasta un máximo razonable.
async function rows<T>(
  read: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  max = 20000,
): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; offset < max; offset += 1000) {
    const { data, error } = await read(offset, offset + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export const listMyReportSections = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.rpc("my_modules");
    const mine = new Set<string>(data ?? []);
    return REPORT_KEYS.filter((k) => mine.has(k));
  });

export const getDashboardReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => reportInput.parse(v))
  .handler(async ({ context, data }) => {
    const { data: mine } = await context.supabase.rpc("my_modules");
    const allowed = new Set<string>(mine ?? []);
    const keys = data.modules.filter((k) => allowed.has(k));
    const from = data.from;
    const to = data.to;
    const fromTs = `${from}T00:00:00`;
    const toTs = `${to}T23:59:59.999`;
    const inRange = (iso: string | null) =>
      Boolean(iso) && iso!.slice(0, 10) >= from && iso!.slice(0, 10) <= to;
    const admin = await db();
    // Staff reports only cover their own company. Super Admin: the chosen company, or all.
    // Clients have no company: every module section is already denied to them.
    const { companyScope, scopeClientIds } = await import("@/lib/company-scope.server");
    const scope = keys.length ? await companyScope(context.userId) : { platform: false, companyId: null };
    const company = scope.companyId;
    const linkedClients = once(async () => {
      const ids = await scopeClientIds(scope);
      return ids ? new Set(ids) : null;
    });
    const ownClients = async <T,>(list: T[], id: (row: T) => string | null) => {
      const allowedIds = await linkedClients();
      return allowedIds ? list.filter((row) => allowedIds.has(id(row) ?? "")) : list;
    };

    // Datos compartidos entre secciones (se leen una sola vez si hacen falta).
    const clients = once(async () => {
      const ids = new Set(
        (
          await rows((s, e) =>
            admin.from("user_roles").select("user_id").eq("role", "client").range(s, e),
          )
        ).map((r) => r.user_id),
      );
      const [profiles, links] = await Promise.all([
        rows((s, e) => admin.from("profiles").select("id,created_at").range(s, e)),
        rows((s, e) => {
          let q = admin
            .from("company_clients")
            .select("client_id,assigned_adviser_id,property_of_interest_id")
            .range(s, e);
          if (company) q = q.eq("company_id", company);
          return q;
        }),
      ]);
      // Adviser and property of interest are kept per company.
      const link = new Map(links.map((l) => [l.client_id, l]));
      return (await ownClients(profiles.filter((p) => ids.has(p.id)), (p) => p.id)).map((p) => ({
        ...p,
        assigned_adviser_id: link.get(p.id)?.assigned_adviser_id ?? null,
        property_of_interest_id: link.get(p.id)?.property_of_interest_id ?? null,
      }));
    });
    const names = once(async () => {
      const ps = await rows((s, e) => admin.from("profiles").select("id,name,email").range(s, e));
      return new Map(ps.map((p) => [p.id, p.name || p.email || "Unknown"]));
    });
    const properties = once(() =>
      rows((s, e) => {
        let q = admin
          .from("properties")
          .select("id,address,unit_type,status,views_count,category_id")
          .range(s, e);
        if (company) q = q.eq("company_id", company);
        return q;
      }),
    );
    const propertyName = (p: { address: string; unit_type: string } | undefined) =>
      p ? `${p.address} · ${p.unit_type}` : "Unknown property";

    const builders: Record<ReportKey, () => Promise<ReportSection>> = {
      properties: async () => {
        const props = await properties();
        const own = new Set(props.map((p) => p.id));
        const views = (
          await rows((s, e) =>
            admin
              .from("property_views")
              .select("viewed_at,property_id")
              .gte("viewed_at", fromTs)
              .lte("viewed_at", toTs)
              .range(s, e),
          )
        ).filter((v) => own.has(v.property_id));
        const top = [...props]
          .sort((a, b) => (b.views_count ?? 0) - (a.views_count ?? 0))
          .slice(0, 8);
        return {
          key: "properties",
          stats: [
            { label: "Total properties", value: props.length },
            { label: "Active", value: props.filter((p) => p.status === "active").length },
            { label: "Not active", value: props.filter((p) => p.status !== "active").length },
            { label: "Page views in range", value: views.length },
          ],
          charts: [
            {
              title: "Page views",
              kind: "line",
              data: bucketize(
                views.flatMap((v) => (v.viewed_at ? [v.viewed_at] : [])),
                from,
                to,
              ),
              unit: "views",
            },
            {
              title: "Properties by status",
              kind: "bar",
              data: countBy(props, (p) => titleCase(p.status ?? "")),
              unit: "properties",
            },
            {
              title: "Most viewed properties (all time)",
              kind: "bar",
              data: top.map((p) => ({ label: propertyName(p), value: p.views_count ?? 0 })),
              unit: "views",
            },
          ],
        };
      },
      categories: async () => {
        const [props, cats] = await Promise.all([
          properties(),
          rows((s, e) => {
            let q = admin.from("property_categories").select("id,name").range(s, e);
            if (company) q = q.eq("company_id", company);
            return q;
          }),
        ]);
        const byId = new Map(cats.map((c) => [c.id, c.name]));
        return {
          key: "categories",
          stats: [
            { label: "Categories", value: cats.length },
            {
              label: "Properties without category",
              value: props.filter((p) => !p.category_id).length,
            },
          ],
          charts: [
            {
              title: "Properties per category",
              kind: "bar",
              data: [
                ...cats.map((c) => ({
                  label: c.name,
                  value: props.filter((p) => p.category_id === c.id).length,
                })),
              ].sort((a, b) => b.value - a.value),
              unit: "properties",
              empty: byId.size ? "" : "No categories yet",
            },
          ],
        };
      },
      clients: async () => {
        const list = await clients();
        const [quals, apps, shows, pipeline] = await Promise.all([
          rows((s, e) => admin.from("qualifications").select("user_id").range(s, e)),
          rows((s, e) => admin.from("applications").select("user_id").range(s, e)),
          rows((s, e) => {
            let q = admin.from("showings").select("user_id").range(s, e);
            if (company) q = q.eq("company_id", company);
            return q;
          }),
          rows((s, e) => {
            let q = admin.from("client_pipeline").select("client_id,status").range(s, e);
            if (company) q = q.eq("company_id", company);
            return q;
          }).catch(() => [] as { client_id: string; status: string }[]),
        ]);
        const saved = new Map(pipeline.map((r) => [r.client_id, r.status]));
        const q = new Set(quals.map((r) => r.user_id));
        const a = new Set(apps.map((r) => r.user_id));
        const sh = new Set(shows.map((r) => r.user_id));
        const derived = (id: string) =>
          a.has(id) ? "Application" : sh.has(id) ? "Showing" : q.has(id) ? "Qualified" : "New";
        const stage = (id: string) =>
          titleCase(saved.get(id) ?? "") === "Unknown"
            ? derived(id)
            : titleCase(saved.get(id) ?? "");
        const order = [
          "New",
          "Qualified",
          "Showing",
          "Application",
          "Approved",
          "Rejected",
          "Disqualified",
          "Rented",
        ];
        const stages = countBy(list, (c) => stage(c.id)).sort(
          (x, y) => order.indexOf(x.label) - order.indexOf(y.label),
        );
        return {
          key: "clients",
          stats: [
            { label: "Total clients", value: list.length },
            { label: "New in range", value: list.filter((c) => inRange(c.created_at)).length },
            { label: "With qualification", value: list.filter((c) => q.has(c.id)).length },
            { label: "With application", value: list.filter((c) => a.has(c.id)).length },
            { label: "Rented", value: list.filter((c) => saved.get(c.id) === "rented").length },
          ],
          charts: [
            {
              title: "New clients",
              kind: "line",
              data: bucketize(
                list.filter((c) => c.created_at).map((c) => c.created_at as string),
                from,
                to,
              ),
              unit: "clients",
            },
            { title: "Clients by stage", kind: "column", data: stages, unit: "clients" },
          ],
        };
      },
      clients_assign: async () => {
        const [list, n, props] = await Promise.all([clients(), names(), properties()]);
        const propMap = new Map(props.map((p) => [p.id, p]));
        const assigned = list.filter((c) => c.assigned_adviser_id);
        return {
          key: "clients_assign",
          stats: [
            { label: "Assigned to an agent", value: assigned.length },
            { label: "Without agent", value: list.length - assigned.length },
            {
              label: "With property of interest",
              value: list.filter((c) => c.property_of_interest_id).length,
            },
          ],
          charts: [
            {
              title: "Clients per agent",
              kind: "bar",
              data: countBy(assigned, (c) => n.get(c.assigned_adviser_id as string) ?? "Unknown"),
              unit: "clients",
            },
            {
              title: "Most requested properties",
              kind: "bar",
              data: countBy(
                list.filter((c) => c.property_of_interest_id),
                (c) => propertyName(propMap.get(c.property_of_interest_id as string)),
              ).slice(0, 8),
              unit: "clients",
            },
          ],
        };
      },
      qualifications: async () => {
        const all = (
          await ownClients(
            await rows((s, e) =>
              admin.from("qualifications").select("created_at,user_id,company_id").range(s, e),
            ),
            (r) => r.user_id,
          )
        ).concat(
          company
            ? (
                await rows((s, e) =>
                  admin
                    .from("qualifications")
                    .select("created_at,user_id,company_id")
                    .is("user_id", null)
                    .eq("company_id", company)
                    .range(s, e),
                )
              )
            : [],
        );
        return {
          key: "qualifications",
          stats: [
            { label: "Total qualifications", value: all.length },
            { label: "Submitted in range", value: all.filter((r) => inRange(r.created_at)).length },
          ],
          charts: [
            {
              title: "Qualifications submitted",
              kind: "line",
              data: bucketize(
                all.filter((r) => r.created_at).map((r) => r.created_at as string),
                from,
                to,
              ),
              unit: "qualifications",
            },
          ],
        };
      },
      applications: async () => {
        const all = await ownClients(
          await rows((s, e) => admin.from("applications").select("created_at,user_id").range(s, e)),
          (r) => r.user_id,
        );
        return {
          key: "applications",
          stats: [
            { label: "Total applications", value: all.length },
            { label: "Submitted in range", value: all.filter((r) => inRange(r.created_at)).length },
          ],
          charts: [
            {
              title: "Applications submitted",
              kind: "line",
              data: bucketize(
                all.filter((r) => r.created_at).map((r) => r.created_at as string),
                from,
                to,
              ),
              unit: "applications",
            },
          ],
        };
      },
      documents_all: async () => {
        const docs = await ownClients(
          await rows((s, e) =>
            admin.from("application_documents").select("user_id,category,created_at").range(s, e),
          ).catch(() => []),
          (r) => r.user_id,
        );
        const perUser = new Map<string, Set<string>>();
        for (const d of docs)
          perUser.set(d.user_id, (perUser.get(d.user_id) ?? new Set()).add(d.category));
        const complete = [...perUser.values()].filter((c) =>
          ["ssn_front", "ssn_back", "pay_stub", "credit_report"].every((k) => c.has(k)),
        ).length;
        const labels: Record<string, string> = {
          ssn_front: "SSN — front",
          ssn_back: "SSN — back",
          pay_stub: "Pay stubs",
          credit_report: "Credit report",
        };
        return {
          key: "documents_all",
          stats: [
            { label: "Documents uploaded", value: docs.length },
            { label: "Clients with documents", value: perUser.size },
            { label: "Clients with complete files", value: complete },
          ],
          charts: [
            {
              title: "Documents by type",
              kind: "column",
              data: ["ssn_front", "ssn_back", "pay_stub", "credit_report"].map((k) => ({
                label: labels[k] ?? k,
                value: docs.filter((d) => d.category === k).length,
              })),
              unit: "files",
            },
            {
              title: "Documents uploaded",
              kind: "line",
              data: bucketize(
                docs.map((d) => d.created_at),
                from,
                to,
              ),
              unit: "files",
            },
          ],
        };
      },
      showings: async () => {
        // Con "showings_all" se ven todos; si no, solo los de clientes asignados a este usuario.
        let query = admin
          .from("showings")
          .select("user_id,showing_date,status,property_id")
          .gte("showing_date", from)
          .lte("showing_date", to);
        if (company) query = query.eq("company_id", company);
        if (!allowed.has("showings_all")) {
          const mineClients = (await clients())
            .filter((c) => c.assigned_adviser_id === context.userId)
            .map((c) => c.id);
          if (!mineClients.length)
            query = query.in("user_id", ["00000000-0000-0000-0000-000000000000"]);
          else query = query.in("user_id", mineClients);
        }
        const list = await rows((s, e) => query.range(s, e));
        const props = new Map((await properties()).map((p) => [p.id, p]));
        const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(
          new Date(),
        );
        const order = ["Pending", "Confirmed", "Completed", "Cancelled"];
        return {
          key: "showings",
          stats: [
            {
              label: "Showings in range",
              value: list.length,
              hint: allowed.has("showings_all") ? "All clients" : "Your clients",
            },
            {
              label: "Upcoming",
              value: list.filter((s) => s.showing_date >= today && s.status !== "cancelled").length,
            },
            { label: "Completed", value: list.filter((s) => s.status === "completed").length },
            { label: "Cancelled", value: list.filter((s) => s.status === "cancelled").length },
          ],
          charts: [
            {
              title: "Showings per date",
              kind: "line",
              data: bucketize(
                list.map((s) => s.showing_date),
                from,
                to,
              ),
              unit: "showings",
            },
            {
              title: "Showings by status",
              kind: "column",
              data: countBy(list, (s) => titleCase(s.status ?? "pending")).sort(
                (a, b) => order.indexOf(a.label) - order.indexOf(b.label),
              ),
              unit: "showings",
            },
            {
              title: "Most visited properties",
              kind: "bar",
              data: countBy(list, (s) => propertyName(props.get(s.property_id))).slice(0, 8),
              unit: "showings",
            },
          ],
        };
      },
      showings_all: async () => {
        const [list, cl, n] = await Promise.all([
          rows((s, e) => {
            let q = admin
              .from("showings")
              .select("user_id")
              .gte("showing_date", from)
              .lte("showing_date", to)
              .range(s, e);
            if (company) q = q.eq("company_id", company);
            return q;
          }),
          clients(),
          names(),
        ]);
        const agentOf = new Map(cl.map((c) => [c.id, c.assigned_adviser_id]));
        return {
          key: "showings_all",
          stats: [{ label: "Showings in range (all agents)", value: list.length }],
          charts: [
            {
              title: "Showings per agent",
              kind: "bar",
              data: countBy(list, (s) => {
                const agent = agentOf.get(s.user_id);
                return agent ? (n.get(agent) ?? "Unknown") : "No agent";
              }),
              unit: "showings",
            },
          ],
        };
      },
      users: async () => {
        const [everyone, everyRole, staff, linked] = await Promise.all([
          rows((s, e) => admin.from("profiles").select("id,created_at").range(s, e)),
          rows((s, e) => admin.from("user_roles").select("user_id,role").range(s, e)),
          rows((s, e) => {
            let q = admin.from("company_members").select("user_id,role").range(s, e);
            if (company) q = q.eq("company_id", company);
            return q;
          }),
          linkedClients(),
        ]);
        // A company counts its own staff and its own clients only.
        const staffRole = new Map(staff.map((m) => [m.user_id, m.role]));
        const visible = (id: string) => !linked || staffRole.has(id) || linked.has(id);
        const profiles = everyone.filter((p) => visible(p.id));
        const roles = everyRole
          .filter((r) => visible(r.user_id))
          .map((r) => ({ ...r, role: staffRole.get(r.user_id) ?? r.role }));
        return {
          key: "users",
          stats: [
            { label: "Total users", value: profiles.length },
            {
              label: "Signed up in range",
              value: profiles.filter((p) => inRange(p.created_at)).length,
            },
          ],
          charts: [
            {
              title: "Users by role",
              kind: "column",
              data: countBy(roles, (r) => titleCase(r.role)),
              unit: "users",
            },
            {
              title: "Sign-ups",
              kind: "line",
              data: bucketize(
                profiles.filter((p) => p.created_at).map((p) => p.created_at as string),
                from,
                to,
              ),
              unit: "users",
            },
          ],
        };
      },
      roles: async () => {
        const scoped = <T extends { company_id: string }>(list: T[]) =>
          company ? list.filter((r) => r.company_id === company) : list;
        const [companyRoles, companyRoleModules, memberRows] = await Promise.all([
          rows((s, e) => admin.from("company_roles").select("company_id,slug,name").range(s, e)),
          rows((s, e) => admin.from("company_role_modules").select("company_id,role").range(s, e)),
          rows((s, e) => admin.from("company_members").select("company_id,role").range(s, e)),
        ]);
        const key = (r: { company_id: string }, slug: string) => `${r.company_id}:${slug}`;
        const roleRows = scoped(companyRoles).map((r) => ({ slug: key(r, r.slug), name: r.name }));
        const roleModules = scoped(companyRoleModules).map((r) => ({ role: key(r, r.role) }));
        const assignments = scoped(memberRows).map((r) => ({ role: key(r, r.role) }));
        return {
          key: "roles",
          stats: [{ label: "Roles", value: roleRows.length }],
          charts: [
            {
              title: "Users per role",
              kind: "bar",
              data: roleRows
                .map((r) => ({
                  label: r.name,
                  value: assignments.filter((a) => a.role === r.slug).length,
                }))
                .sort((a, b) => b.value - a.value),
              unit: "users",
            },
            {
              title: "Permissions per role",
              kind: "bar",
              data: roleRows
                .map((r) => ({
                  label: r.name,
                  value:
                    r.slug.endsWith(":admin")
                      ? REPORT_KEYS.length
                      : roleModules.filter((m) => m.role === r.slug).length,
                }))
                .sort((a, b) => b.value - a.value),
              unit: "permissions",
            },
          ],
        };
      },
    };

    const sections: ReportSection[] = [];
    for (const key of keys) {
      try {
        sections.push(await builders[key]());
      } catch (error) {
        console.error(`[dashboard] ${key} failed:`, error instanceof Error ? error.message : error);
        sections.push({ key, stats: [], charts: [] });
      }
    }
    return { from, to, sections, denied: data.modules.filter((k) => !allowed.has(k)) };
  });
