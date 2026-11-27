import { createServerFn, createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { clientsFilters, assignmentInput, clientPage } from "@/lib/clients";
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
    const { readClientAgents } = await import("@/lib/clients-options.server");
    return readClientAgents();
  });
export const listActiveProperties = createServerFn({ method: "POST" })
  .middleware([requireClients()])
  .handler(async () => {
    const { readActiveClientProperties } = await import("@/lib/clients-options.server");
    return readActiveClientProperties();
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
