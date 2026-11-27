import { createFileRoute } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { QualificationDetailPage } from "@/components/qualifications/QualificationPages";
export const Route = createFileRoute("/_authenticated/qualifications/$id/")({
  head: () => adminHead("My Qualification Details"),
  component: () => {
    const { id } = Route.useParams();
    return <QualificationDetailPage id={id} />;
  },
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
