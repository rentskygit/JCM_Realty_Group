import { createFileRoute } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { requireModule } from "@/lib/access.functions";
import { QualificationDetailPage } from "@/components/qualifications/QualificationPages";
export const Route = createFileRoute("/_authenticated/admin/qualifications/$id/")({
  beforeLoad: () => requireModule({ data: { moduleKey: "qualifications" } }),
  head: () => adminHead("Qualification Details"),
  component: () => {
    const { id } = Route.useParams();
    return <QualificationDetailPage id={id} staff />;
  },
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
