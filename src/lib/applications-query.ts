import { queryOptions } from "@tanstack/react-query";
import {
  getMyApplication,
  getApplication,
  listApplications,
  listApplicationUsers,
} from "@/lib/applications.functions";
import type { ApplicationFilters } from "@/lib/application-validation";
export const myApplicationQuery = queryOptions({
  queryKey: ["applications", "mine"],
  queryFn: () => getMyApplication(),
});
export const applicationQuery = (id: string) =>
  queryOptions({
    queryKey: ["applications", "detail", id],
    queryFn: () => getApplication({ data: { id } }),
  });
export const applicationsQuery = (filters: ApplicationFilters) =>
  queryOptions({
    queryKey: ["applications", "list", filters],
    queryFn: () => listApplications({ data: filters }),
  });
export const applicationUsersQuery = queryOptions({
  queryKey: ["applications", "clients"],
  queryFn: () => listApplicationUsers(),
});
