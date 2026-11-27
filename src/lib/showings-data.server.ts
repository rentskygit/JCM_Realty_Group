import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { AGENT_ROLES, type Agent } from "@/lib/clients";
import { assertShowingScope, fullShowingDates, showingToday } from "@/lib/showings";
export async function fullDates(client: SupabaseClient<Database>, userId: string) {
  const rows: { showing_date: string }[] = [];
  for (let start = 0; ; start += 1000) {
    const result = await client
      .from("showings")
      .select("showing_date")
      .eq("user_id", userId)
      .gte("showing_date", showingToday())
      .order("id")
      .range(start, start + 999);
    if (result.error) throw new Error(result.error.message);
    rows.push(...result.data);
    if (result.data.length < 1000) break;
  }
  return fullShowingDates(rows);
}
export async function staffClient(userId: string, actor: string, all: boolean) {
  const r = await supabaseAdmin
    .from("profiles")
    .select("id,name,email,assigned_adviser_id")
    .eq("id", userId)
    .maybeSingle();
  if (r.error) throw new Error(r.error.message);
  if (!r.data) throw new Error("Client not found");
  assertShowingScope(all, actor, r.data.assigned_adviser_id);
  const agent = r.data.assigned_adviser_id
    ? await supabaseAdmin
        .from("profiles")
        .select("name")
        .eq("id", r.data.assigned_adviser_id)
        .maybeSingle()
    : null;
  if (agent?.error) throw new Error(agent.error.message);
  return { ...r.data, adviser_name: agent?.data?.name ?? null };
}
export async function showingAgents() {
  const roles: { user_id: string; role: string }[] = [];
  for (let start = 0; ; start += 1000) {
    const r = await supabaseAdmin
      .from("user_roles")
      .select("user_id,role")
      .in("role", AGENT_ROLES)
      .order("id")
      .range(start, start + 999);
    if (r.error) throw new Error(r.error.message);
    roles.push(...r.data);
    if (r.data.length < 1000) break;
  }
  const ids = [...new Set(roles.map((r) => r.user_id))];
  const agents: Agent[] = [];
  for (let start = 0; start < ids.length; start += 200) {
    const r = await supabaseAdmin
      .from("profiles")
      .select("id,name,email")
      .in("id", ids.slice(start, start + 200));
    if (r.error) throw new Error(r.error.message);
    agents.push(
      ...r.data.map((p) => ({
        ...p,
        roles: roles.filter((r) => r.user_id === p.id).map((r) => r.role),
      })),
    );
  }
  return agents.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
}
export async function showingProperties() {
  const rows: {
    id: string;
    address: string;
    unit_type: string;
    city: string | null;
    state: string | null;
  }[] = [];
  for (let start = 0; ; start += 1000) {
    const r = await supabaseAdmin
      .from("properties")
      .select("id,address,unit_type,city,state")
      .eq("status", "active")
      .order("address")
      .order("id")
      .range(start, start + 999);
    if (r.error) throw new Error(r.error.message);
    rows.push(...r.data);
    if (r.data.length < 1000) break;
  }
  return rows;
}
export async function schedulableClients(actor: string, all: boolean) {
  const roles: string[] = [];
  for (let start = 0; ; start += 1000) {
    const r = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "client")
      .order("id")
      .range(start, start + 999);
    if (r.error) throw new Error(r.error.message);
    roles.push(...r.data.map((r) => r.user_id));
    if (r.data.length < 1000) break;
  }
  const rows: { id: string; name: string | null; email: string | null }[] = [];
  for (let start = 0; start < roles.length; start += 200) {
    let q = supabaseAdmin
      .from("profiles")
      .select("id,name,email")
      .in("id", roles.slice(start, start + 200));
    if (!all) q = q.eq("assigned_adviser_id", actor);
    const r = await q;
    if (r.error) throw new Error(r.error.message);
    rows.push(...r.data);
  }
  return rows.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
}
