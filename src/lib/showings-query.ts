import { queryOptions } from "@tanstack/react-query";
import {
  listMyShowings,
  getUpcomingShowingCount,
  listShowingClients,
  getClientShowings,
  listSchedulableClients,
  listShowingAgents,
  listShowingActiveProperties,
  listAssignableAgents,
} from "@/lib/showings.functions";
import type { ShowingClientsFilters, ClientShowingsFilters } from "@/lib/showings";
export const myShowingsQuery = (page: number) =>
  queryOptions({
    queryKey: ["showings", "mine", page],
    queryFn: () => listMyShowings({ data: { page } }),
  });
export const upcomingShowingsQuery = queryOptions({
  queryKey: ["showings", "upcoming"],
  queryFn: () => getUpcomingShowingCount(),
});
export const showingClientsQuery = (filters: ShowingClientsFilters) =>
  queryOptions({
    queryKey: ["showings", "clients", filters],
    queryFn: () => listShowingClients({ data: filters }),
  });
export const clientShowingsQuery = (userId: string, filters: ClientShowingsFilters) =>
  queryOptions({
    queryKey: ["showings", "client", userId, filters],
    queryFn: () => getClientShowings({ data: { userId, ...filters } }),
  });
export const schedulableClientsQuery = queryOptions({
  queryKey: ["showings", "schedulable"],
  queryFn: () => listSchedulableClients(),
});
export const showingAgentsQuery = queryOptions({
  queryKey: ["showings", "agents"],
  queryFn: () => listShowingAgents(),
});
export const showingPropertiesQuery = queryOptions({
  queryKey: ["showings", "properties"],
  queryFn: () => listShowingActiveProperties(),
});
export const assignableAgentsQuery = queryOptions({
  queryKey: ["showings", "assignable-agents"],
  queryFn: () => listAssignableAgents(),
});
