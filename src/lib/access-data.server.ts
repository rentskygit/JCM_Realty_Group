import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { User } from "@supabase/supabase-js";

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
export async function accessCatalog() {
  const [roles, modules, roleModules, assignments] = await Promise.all([
    allRows((s, e) => supabaseAdmin.from("roles").select("*").order("slug").range(s, e)),
    allRows((s, e) =>
      supabaseAdmin.from("modules").select("*").order("sort_order").order("key").range(s, e),
    ),
    allRows((s, e) =>
      supabaseAdmin
        .from("role_modules")
        .select("role,module_key")
        .order("role")
        .order("module_key")
        .range(s, e),
    ),
    allRows((s, e) =>
      supabaseAdmin.from("user_roles").select("user_id,role").order("id").range(s, e),
    ),
  ]);
  return {
    roles: roles.map((role) => ({
      ...role,
      users_count: assignments.filter((row) => row.role === role.slug).length,
    })),
    modules,
    roleModules,
  };
}
export async function accessUsers() {
  const [catalog, profiles, assignments, overrides] = await Promise.all([
    accessCatalog(),
    allRows((s, e) =>
      supabaseAdmin
        .from("profiles")
        .select("id,name,email,phone,can_view_all_showings")
        .order("id")
        .range(s, e),
    ),
    allRows((s, e) =>
      supabaseAdmin.from("user_roles").select("user_id,role").order("id").range(s, e),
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
  // Retain accounts whose public cleanup completed but Auth deletion failed,
  // so the administrator can retry deletion rather than lose the account row.
  const authUsers: User[] = [];
  for (let page = 1; ; page++) {
    const result = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (result.error) throw new Error(result.error.message);
    authUsers.push(...result.data.users);
    if (result.data.users.length < 1000) break;
  }
  const missing = authUsers
    .filter((account) => !profiles.some((p) => p.id === account.id))
    .map((account) => ({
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
    }));
  return {
    ...catalog,
    users: [...profiles, ...missing].map((profile) => ({
      ...profile,
      roles: assignments.filter((row) => row.user_id === profile.id).map((row) => row.role),
      overrides: overrides.filter((row) => row.user_id === profile.id),
    })),
  };
}
