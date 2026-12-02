import { createFileRoute } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { requireModule } from "@/lib/access.functions";
import { ApplicationDetailPage } from "@/components/applications/ApplicationPages";
export const Route = createFileRoute("/_authenticated/admin/applications/$id/")({
  beforeLoad: () => requireModule({ data: { moduleKey: "applications" } }),
  head: () => adminHead("Application Details"),
  component: () => {
    const { id } = Route.useParams();
    return <ApplicationDetailPage id={id} staff />;
  },
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
