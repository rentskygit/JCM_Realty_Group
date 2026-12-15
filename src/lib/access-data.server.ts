import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { User } from "@supabase/supabase-js";
import {
  clientCompanyNames,
  companyNames,
  scopeClientIds,
  type CompanyScope,
} from "@/lib/company-scope.server";

async function allRows<T>(
  read: (
    start: number,
    end: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await read(offset, offset + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return rows;
  }
}
async function members(scope: CompanyScope) {
  return allRows((s, e) => {
    let query = supabaseAdmin
      .from("company_members")
      .select("company_id,user_id,role,is_owner,status")
      .order("user_id")
      .range(s, e);
    if (scope.companyId) query = query.eq("company_id", scope.companyId);
    return query;
  });
}
// Roles and permissions belong to a company. Staff only ever get their own company's roles;
// Super Admin gets the chosen company's, or every company's in "All companies".
export async function accessCatalog(scope: CompanyScope) {
  const [roles, platformRoles, modules, roleModules, assignments, names] = await Promise.all([
    allRows((s, e) => {
      let query = supabaseAdmin
        .from("company_roles")
        .select("*")
        .order("company_id")
        .order("slug")
        .range(s, e);
      if (scope.companyId) query = query.eq("company_id", scope.companyId);
      return query;
    }),
    allRows((s, e) =>
      supabaseAdmin
        .from("roles")
        .select("*")
        .in("slug", scope.platform ? ["client", "super_admin"] : ["client"])
        .order("slug")
        .range(s, e),
    ),
    allRows((s, e) =>
      supabaseAdmin
        .from("modules")
        .select("*")
        .eq("platform_only", false)
        .order("sort_order")
        .order("key")
        .range(s, e),
    ),
    allRows((s, e) => {
      let query = supabaseAdmin
        .from("company_role_modules")
        .select("company_id,role,module_key")
        .order("company_id")
        .order("role")
        .order("module_key")
        .range(s, e);
      if (scope.companyId) query = query.eq("company_id", scope.companyId);
      return query;
    }),
    members(scope),
    companyNames(),
  ]);
  // Nombres de quienes tienen cada rol (para avisar a quién afecta borrarlo)
  const memberIds = [...new Set(assignments.map((row) => row.user_id))];
  const memberNames = new Map<string, string>();
  for (let i = 0; i < memberIds.length; i += 200) {
    const r = await supabaseAdmin
      .from("profiles")
      .select("id,name,email")
      .in("id", memberIds.slice(i, i + 200));
    for (const p of r.data ?? []) memberNames.set(p.id, p.name || p.email || "Unnamed user");
  }
  return {
    allCompanies: scope.platform && !scope.companyId,
    roles: [
      ...roles.map((role) => {
        const holders = assignments.filter(
          (row) => row.company_id === role.company_id && row.role === role.slug,
        );
        return {
          ...role,
          platform: false,
          company_name: names.get(role.company_id) ?? null,
          users_count: holders.length,
          user_names: holders.map((row) => memberNames.get(row.user_id) ?? "Unnamed user"),
        };
      }),
      // Client and Super Admin are platform roles: listed for reference, never editable here.
      ...platformRoles.map((role) => ({
        ...role,
        platform: true,
        company_id: null as string | null,
        company_name: null as string | null,
        users_count: 0,
        user_names: [] as string[],
      })),
    ],
    modules,
    // A company Admin always has every company module.
    roleModules: roles.flatMap((role) =>
      role.slug === "admin"
        ? modules.map((m) => ({ company_id: role.company_id, role: role.slug, module_key: m.key }))
        : roleModules.filter((rm) => rm.company_id === role.company_id && rm.role === role.slug),
    ),
  };
}
export async function accessUsers(scope: CompanyScope) {
  const all = scope.platform && !scope.companyId;
  const [catalog, staff, clientIds, supers, names] = await Promise.all([
    accessCatalog(scope),
    members(scope),
    scopeClientIds(scope),
    allRows((s, e) =>
      supabaseAdmin
        .from("user_roles")
        .select("user_id")
        .eq("role", "super_admin")
        .order("id")
        .range(s, e),
    ),
    companyNames(),
  ]);
  const superIds = new Set(supers.map((row) => row.user_id));
  const staffOf = new Map(staff.map((row) => [row.user_id, row]));
  // A person who works for another company is never shown as this company's client.
  const elsewhere = all
    ? new Set<string>()
    : new Set(
        (
          await allRows((s, e) =>
            supabaseAdmin.from("company_members").select("user_id").order("user_id").range(s, e),
          )
        ).map((row) => row.user_id),
      );
  // JCM es la compañía operadora: ve a TODOS los clientes (de cualquier compañía o sin
  // compañía, por ejemplo quien quedó como cliente al borrar un rol). Las compañías socias
  // siguen viendo solo a los suyos.
  const operator =
    !all && scope.companyId
      ? Boolean(
          (
            await supabaseAdmin
              .from("companies")
              .select("is_operator")
              .eq("id", scope.companyId)
              .maybeSingle()
          ).data?.is_operator,
        )
      : false;
  const visible = operator
    ? null
    : clientIds
      ? new Set([
          ...staff.map((row) => row.user_id),
          ...clientIds.filter((id) => !elsewhere.has(id) && !superIds.has(id)),
        ])
      : null;
  const [profiles, overrides] = await Promise.all([
    allRows((s, e) =>
      supabaseAdmin
        .from("profiles")
        .select("id,name,email,phone,can_view_all_showings")
        .order("id")
        .range(s, e),
    ),
    allRows((s, e) =>
      supabaseAdmin
        .from("user_module_overrides")
        .select("user_id,module_key,granted")
        .order("user_id")
        .order("module_key")
        .range(s, e),
    ),
  ]);
  const shown = profiles.filter((p) =>
    visible
      ? visible.has(p.id)
      : operator
        ? // JCM: su personal y todos los clientes (no el personal de otras compañías)
          staffOf.has(p.id) || (!elsewhere.has(p.id) && !superIds.has(p.id))
        : true,
  );
  // "All companies": clients show the companies they belong to.
  const clientCompanies = await clientCompanyNames(
    scope,
    shown.filter((p) => !staffOf.has(p.id)).map((p) => p.id),
  );
  const missing: typeof profiles = [];
  if (all) {
    // Retain accounts whose profile is missing so the platform administrator can still see them.
    const authUsers: User[] = [];
    for (let page = 1; ; page++) {
      const result = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
      if (result.error) throw new Error(result.error.message);
      authUsers.push(...result.data.users);
      if (result.data.users.length < 1000) break;
    }
    for (const account of authUsers) {
      if (profiles.some((p) => p.id === account.id)) continue;
      missing.push({
        id: account.id,
        name:
          typeof account.user_metadata["name"] === "string"
            ? (account.user_metadata["name"] as string)
            : null,
        email: account.email ?? null,
        phone:
          typeof account.user_metadata["phone"] === "string"
            ? (account.user_metadata["phone"] as string)
            : null,
        can_view_all_showings: false,
      });
    }
  }
  return {
    ...catalog,
    users: [...shown, ...missing].map((profile) => {
      const membership = staffOf.get(profile.id);
      return {
        ...profile,
        roles: [superIds.has(profile.id) ? "super_admin" : (membership?.role ?? "client")],
        is_owner: membership?.is_owner ?? false,
        company_id: membership?.company_id ?? null,
        company_name: membership
          ? (names.get(membership.company_id) ?? null)
          : (clientCompanies[profile.id] ?? null),
        overrides: overrides.filter((row) => row.user_id === profile.id),
      };
    }),
  };
}
