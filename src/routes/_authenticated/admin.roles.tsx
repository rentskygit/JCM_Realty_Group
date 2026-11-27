import { createFileRoute } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { requireModule } from "@/lib/access.functions";
import { accessRolesQuery } from "@/lib/access-query";
import { RolesPage } from "@/components/admin/RolesPage";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
export const Route = createFileRoute("/_authenticated/admin/roles")({
  beforeLoad: () => requireModule({ data: { moduleKey: "roles" } }),
  head: () => adminHead("Roles & Permissions"),
  loader: ({ context }) => context.queryClient.ensureQueryData(accessRolesQuery),
  component: RolesPage,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
