import { createFileRoute } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { applicationUsersQuery } from "@/lib/applications-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { requireModule } from "@/lib/access.functions";
import { AdminApplicationNew } from "@/components/applications/AdminApplicationPages";
export const Route = createFileRoute("/_authenticated/admin/applications/new")({
  beforeLoad: () => requireModule({ data: { moduleKey: "applications" } }),
  head: () => adminHead("New Application"),
  loader: ({ context }) => context.queryClient.ensureQueryData(applicationUsersQuery),
  component: AdminApplicationNew,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
