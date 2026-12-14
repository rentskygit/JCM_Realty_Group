import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AUDIT_PAGE_SIZE, auditFilters } from "@/lib/audit";
import { companyFormInput } from "@/lib/company-form";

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
      // El dueño de la compañía administra las llaves de la API
      isOwner: member.data?.status === "active" && member.data.is_owner === true,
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

const companyColumns =
  "id,name,slug,type,status,email,phone,website,address,city,state,zip_code,is_operator,created_at";

export const listCompanies = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await requirePlatform(context.userId);
    const [companies, members, properties] = await Promise.all([
      db.from("companies").select(companyColumns).order("name"),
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

// Todos los usuarios registrados (menos Super Admin) con la empresa a la que pertenecen.
export const listOwnerCandidates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await requirePlatform(context.userId);
    const people: { id: string; name: string | null; email: string | null }[] = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await db
        .from("profiles")
        .select("id,name,email")
        .order("name")
        .order("id")
        .range(offset, offset + 999);
      if (page.error) throw new Error("Couldn't load users.");
      people.push(...page.data);
      if (page.data.length < 1000) break;
    }
    const [supers, members] = await Promise.all([
      db.from("user_roles").select("user_id").eq("role", "super_admin"),
      db.from("company_members").select("user_id,company_id,is_owner,role,company:companies(name)"),
    ]);
    if (supers.error || members.error) throw new Error("Couldn't load users.");
    const excluded = new Set(supers.data.map((r) => r.user_id));
    const membership = new Map(members.data.map((m) => [m.user_id, m]));
    return people
      .filter((p) => !excluded.has(p.id))
      .map((p) => {
        const m = membership.get(p.id);
        return {
          id: p.id,
          name: p.name || p.email || "User",
          email: p.email,
          companyId: m?.company_id ?? null,
          companyName: m?.company?.name ?? null,
          isOwner: m?.is_owner ?? false,
          role: m?.role ?? null,
        };
      });
  });

export const saveCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => companyFormInput.parse(v))
  .handler(async ({ context, data }) => {
    const db = await requirePlatform(context.userId);
    const { id, ownerId, ...fields } = data;
    const website =
      fields.website && !/^https?:\/\//i.test(fields.website)
        ? `https://${fields.website}`
        : fields.website;
    const result = await db.rpc("save_company_with_owner", {
      p_actor: context.userId,
      p_id: id as unknown as string,
      p_data: { ...fields, website, state: fields.state.toUpperCase() },
      p_owner: ownerId as unknown as string,
    });
    if (result.error) {
      throw new Error(
        result.error.code === "PGRST202"
          ? "Companies aren't set up yet: run docs/sql/paso-19-jcm-operador.sql in Supabase."
          : result.error.message,
      );
    }
    return { id: result.data as string };
  });

// Ficha completa de una empresa: datos, dueño, equipo y propiedades.
export const getCompanyDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ id: z.uuid() }).parse(v))
  .handler(async ({ context, data }) => {
    const db = await requirePlatform(context.userId);
    const [company, members, properties] = await Promise.all([
      db
        .from("companies")
        .select(`${companyColumns},created_by,updated_at`)
        .eq("id", data.id)
        .maybeSingle(),
      db
        .from("company_members")
        .select("user_id,role,is_owner,status,created_at,person:profiles(name,email,phone)")
        .eq("company_id", data.id)
        .order("is_owner", { ascending: false }),
      db
        .from("properties")
        .select("id,address,unit_type,city,state,rent,status,views_count,created_at")
        .eq("company_id", data.id)
        .order("created_at", { ascending: false }),
    ]);
    if (company.error || members.error || properties.error)
      throw new Error("Couldn't load the company.");
    if (!company.data) throw new Error("Company not found.");
    return {
      company: company.data,
      members: members.data.map((m) => ({
        id: m.user_id,
        name: m.person?.name || m.person?.email || "User",
        email: m.person?.email ?? null,
        phone: m.person?.phone ?? null,
        role: m.role,
        isOwner: m.is_owner,
        status: m.status,
        since: m.created_at,
      })),
      properties: properties.data,
    };
  });
