import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AUDIT_PAGE_SIZE, auditFilters } from "@/lib/audit";

// Who the caller is on the platform: their company, or (Super Admin) every company to choose from.
export const getCompanyContext = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [roles, member] = await Promise.all([
      supabaseAdmin.from("user_roles").select("role").eq("user_id", context.userId).eq("role", "super_admin").limit(1),
      supabaseAdmin
        .from("company_members")
        .select("company_id,role,is_owner,status,company:companies(id,name,status)")
        .eq("user_id", context.userId)
        .maybeSingle(),
    ]);
    if (roles.error || member.error) throw new Error("Couldn't load your company.");
    const platform = roles.data.length > 0;
    const companies = platform
      ? ((await supabaseAdmin.from("companies").select("id,name,status,type").order("name")).data ?? [])
      : [];
    const own = member.data?.status === "active" ? member.data.company : null;
    return {
      platform,
      company: own ? { id: own.id, name: own.name, status: own.status } : null,
      role: member.data?.status === "active" ? member.data.role : null,
      companies,
    };
  });

// Audit log: only Super Admin can read it.
export const listAuditLog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => auditFilters.parse(v))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { companyScope } = await import("@/lib/company-scope.server");
    const scope = await companyScope(context.userId);
    if (!scope.platform) throw Object.assign(new Error("Access denied"), { statusCode: 403 });
    let query = supabaseAdmin
      .from("audit_log")
      .select(
        "id,action,entity,entity_id,details,created_at,company_id,actor_id,company:companies(name),actor:profiles(name,email)",
        { count: "exact" },
      )
      .order("created_at", { ascending: false });
    const company = data.company !== "all" ? data.company : scope.companyId;
    if (company) query = query.eq("company_id", company);
    if (data.actor !== "all") query = query.eq("actor_id", data.actor);
    if (data.action) query = query.ilike("action", `${data.action.replace(/[%_,()]/g, "")}%`);
    if (data.from) query = query.gte("created_at", `${data.from}T00:00:00Z`);
    if (data.to) query = query.lte("created_at", `${data.to}T23:59:59.999Z`);
    const result = await query.range((data.page - 1) * AUDIT_PAGE_SIZE, data.page * AUDIT_PAGE_SIZE - 1);
    if (result.error) throw new Error("Couldn't load the audit log.");
    const [companies, actors] = await Promise.all([
      supabaseAdmin.from("companies").select("id,name").order("name"),
      supabaseAdmin.from("audit_log").select("actor_id,actor:profiles(name,email)").not("actor_id", "is", null).limit(1000),
    ]);
    const people = new Map<string, string>();
    for (const row of actors.data ?? [])
      if (row.actor_id) people.set(row.actor_id, row.actor?.name || row.actor?.email || "User");
    return {
      rows: (result.data ?? []).map((row) => ({
        id: row.id,
        action: row.action,
        entity: row.entity,
        entity_id: row.entity_id,
        details: row.details,
        created_at: row.created_at,
        company: row.company?.name ?? "Platform",
        actor: row.actor?.name || row.actor?.email || "System",
      })),
      total: result.count ?? 0,
      companies: companies.data ?? [],
      actors: [...people].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
    };
  });
export const companyIdInput = z.object({ id: z.uuid() });
