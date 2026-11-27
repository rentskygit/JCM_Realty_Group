import { createFileRoute } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { requireModule } from "@/lib/access.functions";
import { accessUsersQuery } from "@/lib/access-query";
import { UsersPage } from "@/components/admin/UsersPage";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
export const Route = createFileRoute("/_authenticated/admin/users")({
  beforeLoad: () => requireModule({ data: { moduleKey: "users" } }),
  head: () => adminHead("Users"),
  loader: ({ context }) => context.queryClient.ensureQueryData(accessUsersQuery),
  component: UsersPage,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
