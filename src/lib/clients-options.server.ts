import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Agent, ClientProperty } from "@/lib/clients";
import type { CompanyScope } from "@/lib/company-scope.server";
// Staff who can be assigned to a client: the active members of the company in scope
// (Super Admin in "All companies" gets the staff of every company).
export async function readClientAgents(scope: CompanyScope) {
  const roles = new Map<string, string[]>();
  for (let offset = 0; ; offset += 1000) {
    let query = supabaseAdmin
      .from("company_members")
      .select("user_id,role,company_id")
      .eq("status", "active")
      .order("user_id")
      .range(offset, offset + 999);
    if (scope.companyId) query = query.eq("company_id", scope.companyId);
    const result = await query;
    if (result.error) throw new Error("Couldn't load agent roles.");
    for (const row of result.data ?? []) roles.set(row.user_id, [row.role]);
    if ((result.data ?? []).length < 1000) break;
  }
  const ids = [...roles.keys()];
  const agents: Agent[] = [];
  for (let offset = 0; offset < ids.length; offset += 200) {
    const result = await supabaseAdmin
      .from("profiles")
      .select("id,name,email")
      .in("id", ids.slice(offset, offset + 200));
    if (result.error) throw new Error("Couldn't load agents.");
    agents.push(...(result.data ?? []).map((p) => ({ ...p, roles: roles.get(p.id) ?? [] })));
  }
  return agents.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
}
export async function readActiveClientProperties(scope: CompanyScope) {
  const properties: ClientProperty[] = [];
  // JCM (operadora) trabaja con las propiedades de todas las empresas.
  const { isOperatorCompany } = await import("@/lib/company-scope.server");
  const operator = await isOperatorCompany(scope.companyId);
  for (let offset = 0; ; offset += 1000) {
    let query = supabaseAdmin
      .from("properties")
      .select("id,address,unit_type,city,state")
      .eq("status", "active")
      .order("address")
      .order("id")
      .range(offset, offset + 999);
    if (scope.companyId && !operator) query = query.eq("company_id", scope.companyId);
    const result = await query;
    if (result.error) throw new Error("Couldn't load properties.");
    properties.push(...(result.data ?? []));
    if ((result.data ?? []).length < 1000) break;
  }
  return properties;
}
