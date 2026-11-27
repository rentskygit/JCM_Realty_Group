import { queryOptions } from "@tanstack/react-query";
import { listAccessRoles, listAccessUsers } from "@/lib/access.functions";
export const accessRolesQuery = queryOptions({
  queryKey: ["access-roles"],
  queryFn: () => listAccessRoles(),
});
export const accessUsersQuery = queryOptions({
  queryKey: ["access-users"],
  queryFn: () => listAccessUsers(),
});
