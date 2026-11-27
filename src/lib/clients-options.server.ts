import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { AGENT_ROLES, type Agent, type ClientProperty } from "@/lib/clients";
export async function readClientAgents() {
  const roles = new Map<string, string[]>();
  for (let offset = 0; ; offset += 1000) {
    const result = await supabaseAdmin
      .from("user_roles")
      .select("user_id,role")
      .in("role", AGENT_ROLES)
      .order("id")
      .range(offset, offset + 999);
    if (result.error) throw new Error("Couldn't load agent roles.");
    for (const row of result.data ?? [])
      roles.set(row.user_id, [...(roles.get(row.user_id) ?? []), row.role]);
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
export async function readActiveClientProperties() {
  const properties: ClientProperty[] = [];
  for (let offset = 0; ; offset += 1000) {
    const result = await supabaseAdmin
      .from("properties")
      .select("id,address,unit_type,city,state")
      .eq("status", "active")
      .order("address")
      .order("id")
      .range(offset, offset + 999);
    if (result.error) throw new Error("Couldn't load properties.");
    properties.push(...(result.data ?? []));
    if ((result.data ?? []).length < 1000) break;
  }
  return properties;
}
