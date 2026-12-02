import { createFileRoute } from "@tanstack/react-router";
import { qualificationHead } from "@/lib/qualification-head";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { ApplicationDetailPage } from "@/components/applications/ApplicationPages";
export const Route = createFileRoute("/_authenticated/applications/$id/")({
  head: () => qualificationHead("My Application Details"),
  component: () => {
    const { id } = Route.useParams();
    return <ApplicationDetailPage id={id} />;
  },
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
