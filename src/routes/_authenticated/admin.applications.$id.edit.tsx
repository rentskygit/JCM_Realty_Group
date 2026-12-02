import { createFileRoute } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { applicationUsersQuery } from "@/lib/applications-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { requireModule } from "@/lib/access.functions";
import { AdminApplicationEdit } from "@/components/applications/AdminApplicationPages";
export const Route = createFileRoute("/_authenticated/admin/applications/$id/edit")({
  beforeLoad: () => requireModule({ data: { moduleKey: "applications" } }),
  head: () => adminHead("Edit Application"),
  loader: ({ context }) => context.queryClient.ensureQueryData(applicationUsersQuery),
  component: () => {
    const { id } = Route.useParams();
    return <AdminApplicationEdit id={id} />;
  },
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
