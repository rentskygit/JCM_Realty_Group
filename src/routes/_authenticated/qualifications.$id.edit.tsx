import { createFileRoute } from "@tanstack/react-router";
import { qualificationHead } from "@/lib/qualification-head";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { MyQualificationForm } from "@/components/qualifications/QualificationPages";
export const Route = createFileRoute("/_authenticated/qualifications/$id/edit")({
  head: () => qualificationHead("Edit My Qualification"),
  component: () => <MyQualificationForm edit />,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
