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
      supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", context.userId)
        .eq("role", "super_admin")
        .limit(1),
      supabaseAdmin
        .from("company_members")
        .select("company_id,role,is_owner,status,company:companies(id,name,status)")
        .eq("user_id", context.userId)
        .maybeSingle(),
    ]);
    if (roles.error || member.error) throw new Error("Couldn't load your company.");
    const platform = roles.data.length > 0;
    const companies = platform
      ? ((await supabaseAdmin.from("companies").select("id,name,status,type").order("name")).data ??
        [])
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
    const result = await query.range(
      (data.page - 1) * AUDIT_PAGE_SIZE,
      data.page * AUDIT_PAGE_SIZE - 1,
    );
    if (result.error) throw new Error("Couldn't load the audit log.");
    const [companies, actors] = await Promise.all([
      supabaseAdmin.from("companies").select("id,name").order("name"),
      supabaseAdmin
        .from("audit_log")
        .select("actor_id,actor:profiles(name,email)")
        .not("actor_id", "is", null)
        .limit(1000),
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
      actors: [...people]
        .map(([id, name]) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  });
export const companyIdInput = z.object({ id: z.uuid() });

// ---------- Companies module (Super Admin only) ----------
async function requirePlatform(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .limit(1);
  if (!data?.length)
    throw Object.assign(new Error("Only Super Admin can manage companies."), { statusCode: 403 });
  return supabaseAdmin;
}

export const companyInput = z.object({
  id: z.uuid().nullable(),
  name: z.string().trim().min(1, "Enter the company name.").max(200),
  type: z.enum(["owner", "property_manager", "brokerage"]),
  status: z.enum(["pending", "active", "suspended"]),
  email: z.union([z.literal(""), z.email("Enter a valid email.").max(254)]),
  phone: z.string().trim().max(32),
  website: z.string().trim().max(300),
  address: z.string().trim().max(200),
  city: z.string().trim().max(100),
  state: z.string().trim().max(50),
  zip_code: z.string().trim().max(20),
});
export type CompanyInput = z.infer<typeof companyInput>;

export const listCompanies = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await requirePlatform(context.userId);
    const [companies, members, properties] = await Promise.all([
      db
        .from("companies")
        .select(
          "id,name,slug,type,status,email,phone,website,address,city,state,zip_code,created_at",
        )
        .order("name"),
      db
        .from("company_members")
        .select("company_id,user_id,role,is_owner,status,person:profiles(name,email)"),
      db.from("properties").select("company_id,status"),
    ]);
    if (companies.error || members.error || properties.error)
      throw new Error("Couldn't load companies.");
    return (companies.data ?? []).map((c) => {
      const team = (members.data ?? []).filter((m) => m.company_id === c.id);
      const owner = team.find((m) => m.is_owner);
      const props = (properties.data ?? []).filter((p) => p.company_id === c.id);
      return {
        ...c,
        owner: owner
          ? {
              id: owner.user_id,
              name: owner.person?.name || owner.person?.email || "User",
              email: owner.person?.email ?? null,
            }
          : null,
        members: team.filter((m) => m.status === "active").length,
        properties: props.length,
        activeProperties: props.filter((p) => p.status === "active").length,
      };
    });
  });

export const saveCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => companyInput.parse(v))
  .handler(async ({ context, data }) => {
    const db = await requirePlatform(context.userId);
    const { id, ...fields } = data;
    const result = await db.rpc("save_company", {
      p_actor: context.userId,
      p_id: id as unknown as string,
      p_data: fields,
    });
    if (result.error) {
      throw new Error(
        result.error.code === "PGRST202"
          ? "Companies aren't set up yet: run docs/sql/paso-18-crear-empresas.sql in Supabase."
          : result.error.message,
      );
    }
    return { id: result.data as string };
  });

// Usuarios que se pueden asignar como dueños (no Super Admin), con su empresa actual.
export const searchCompanyOwners = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ query: z.string().trim().max(100) }).parse(v))
  .handler(async ({ context, data }) => {
    const db = await requirePlatform(context.userId);
    const term = data.query.replace(/[%_,()]/g, "");
    if (term.length < 2) return [];
    const people = await db
      .from("profiles")
      .select("id,name,email")
      .or(`name.ilike.%${term}%,email.ilike.%${term}%`)
      .order("name")
      .limit(20);
    const ids = (people.data ?? []).map((p) => p.id);
    if (!ids.length) return [];
    const [supers, members] = await Promise.all([
      db.from("user_roles").select("user_id").eq("role", "super_admin").in("user_id", ids),
      db.from("company_members").select("user_id,company:companies(name)").in("user_id", ids),
    ]);
    const excluded = new Set((supers.data ?? []).map((r) => r.user_id));
    const company = new Map((members.data ?? []).map((m) => [m.user_id, m.company?.name ?? null]));
    return (people.data ?? [])
      .filter((p) => !excluded.has(p.id))
      .map((p) => ({
        id: p.id,
        name: p.name || p.email || "User",
        email: p.email,
        company: company.get(p.id) ?? null,
      }));
  });

export const setCompanyOwner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ companyId: z.uuid(), userId: z.uuid() }).parse(v))
  .handler(async ({ context, data }) => {
    const db = await requirePlatform(context.userId);
    const result = await db.rpc("set_company_owner", {
      p_actor: context.userId,
      p_company: data.companyId,
      p_user: data.userId,
    });
    if (result.error) throw new Error(result.error.message);
    return true;
  });
