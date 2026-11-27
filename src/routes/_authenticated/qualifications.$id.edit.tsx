import { createFileRoute } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { MyQualificationForm } from "@/components/qualifications/QualificationPages";
export const Route = createFileRoute("/_authenticated/qualifications/$id/edit")({
  head: () => adminHead("Edit My Qualification"),
  component: () => <MyQualificationForm edit />,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
