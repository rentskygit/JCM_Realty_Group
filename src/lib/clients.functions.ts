import { createServerFn, createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  AGENT_ROLES,
  clientsFilters,
  assignmentInput,
  clientPage,
  type Agent,
  type ClientProperty,
} from "@/lib/clients";
function requireClients(assign = false) {
  return createMiddleware({ type: "function" })
    .middleware([requireSupabaseAuth])
    .server(async ({ context, next }) => {
      for (const key of assign ? ["clients", "clients_assign"] : ["clients"]) {
        const result = await context.supabase.rpc("has_module", {
          _uid: context.userId,
          _module: key,
        });
        if (result.error || !result.data) throw new Error("Access denied");
      }
      return next();
    });
}
export const listClients = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .inputValidator((v: unknown) => clientsFilters.parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("list_clients_page", {
      p_actor: context.userId,
      p_search: data.search,
      p_status: data.status,
      p_agent: data.agent,
      p_property: data.property,
      p_page: data.page,
    });
    if (result.error) throw new Error("Couldn't load clients.");
    return clientPage.parse(result.data);
  });
export const listAgents = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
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
  });
export const listActiveProperties = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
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
  });
export const assignClient = createServerFn({ method: "POST" })
  .middleware([requireClients(true)])
  .inputValidator((v: unknown) => assignmentInput.parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("assign_client", {
      p_actor: context.userId,
      p_client_id: data.clientId,
      p_agent_id: data.agentId as unknown as string,
      p_property_id: data.propertyId as unknown as string,
    });
    if (result.error) throw new Error(result.error.message);
    return true;
  });
