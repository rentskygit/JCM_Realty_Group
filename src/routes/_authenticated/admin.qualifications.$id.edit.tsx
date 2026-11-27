import { createFileRoute } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { clientUsersQuery } from "@/lib/qualifications-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { requireModule } from "@/lib/access.functions";
import { AdminQualificationEdit } from "@/components/qualifications/AdminQualificationPages";
export const Route = createFileRoute("/_authenticated/admin/qualifications/$id/edit")({
  beforeLoad: () => requireModule({ data: { moduleKey: "qualifications" } }),
  head: () => adminHead("Edit Qualification"),
  loader: ({ context }) => context.queryClient.ensureQueryData(clientUsersQuery),
  component: () => {
    const { id } = Route.useParams();
    return <AdminQualificationEdit id={id} />;
  },
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
