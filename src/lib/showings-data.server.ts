import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { CompanyScope } from "@/lib/company-scope.server";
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
// Client as seen by the company in scope: only linked clients, with that company's adviser.
export async function staffClient(userId: string, actor: string, all: boolean, scope: CompanyScope) {
  const r = await supabaseAdmin.from("profiles").select("id,name,email").eq("id", userId).maybeSingle();
  if (r.error) throw new Error(r.error.message);
  let links = supabaseAdmin.from("company_clients").select("company_id,assigned_adviser_id").eq("client_id", userId);
  if (scope.companyId) links = links.eq("company_id", scope.companyId);
  const linked = await links;
  if (linked.error) throw new Error(linked.error.message);
  if (!r.data || (scope.companyId && !linked.data.length)) throw new Error("Client not found");
  const assigned = linked.data.length === 1 ? (linked.data[0]?.assigned_adviser_id ?? null) : null;
  assertShowingScope(all, actor, assigned);
  const agent = assigned
    ? await supabaseAdmin.from("profiles").select("name").eq("id", assigned).maybeSingle()
    : null;
  if (agent?.error) throw new Error(agent.error.message);
  return { ...r.data, assigned_adviser_id: assigned, adviser_name: agent?.data?.name ?? null };
}
export {
  readClientAgents as showingAgents,
  readActiveClientProperties as showingProperties,
} from "@/lib/clients-options.server";
export async function schedulableClients(actor: string, all: boolean, scope: CompanyScope) {
  const clients = new Set<string>();
  for (let start = 0; ; start += 1000) {
    const r = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "client")
      .order("id")
      .range(start, start + 999);
    if (r.error) throw new Error(r.error.message);
    for (const row of r.data) clients.add(row.user_id);
    if (r.data.length < 1000) break;
  }
  // Staff schedule only for clients of their company (advisers: only their assigned ones).
  let ids = [...clients];
  if (scope.companyId || !all) {
    const linked: string[] = [];
    for (let start = 0; ; start += 1000) {
      let q = supabaseAdmin.from("company_clients").select("client_id").order("client_id").range(start, start + 999);
      if (scope.companyId) q = q.eq("company_id", scope.companyId);
      if (!all) q = q.eq("assigned_adviser_id", actor);
      const r = await q;
      if (r.error) throw new Error(r.error.message);
      linked.push(...r.data.map((row) => row.client_id));
      if (r.data.length < 1000) break;
    }
    ids = [...new Set(linked)].filter((id) => clients.has(id));
  }
  const rows: { id: string; name: string | null; email: string | null }[] = [];
  for (let start = 0; start < ids.length; start += 200) {
    const r = await supabaseAdmin.from("profiles").select("id,name,email").in("id", ids.slice(start, start + 200));
    if (r.error) throw new Error(r.error.message);
    rows.push(...r.data);
  }
  return rows.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
}
