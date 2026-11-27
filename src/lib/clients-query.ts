import { queryOptions } from "@tanstack/react-query";
import { listClients, listAgents, listActiveProperties } from "@/lib/clients.functions";
import type { ClientsFilters } from "@/lib/clients";
export const clientsQuery = (filters: ClientsFilters) =>
  queryOptions({
    queryKey: ["clients", "list", filters],
    queryFn: () => listClients({ data: filters }),
  });
export const agentsQuery = queryOptions({
  queryKey: ["clients", "agents"],
  queryFn: () => listAgents(),
});
export const clientPropertiesQuery = queryOptions({
  queryKey: ["clients", "properties"],
  queryFn: () => listActiveProperties(),
});
