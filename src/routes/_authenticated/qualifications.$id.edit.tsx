import { createFileRoute } from "@tanstack/react-router";
import { qualificationHead } from "@/lib/qualification-head";
import { myQualificationDraftQuery, myQualificationQuery } from "@/lib/qualifications-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { MyQualificationForm } from "@/components/qualifications/QualificationPages";
export const Route = createFileRoute("/_authenticated/qualifications/$id/edit")({
  head: () => qualificationHead("Edit My Qualification"),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(myQualificationQuery),
      context.queryClient.ensureQueryData(myQualificationDraftQuery),
    ]),
  component: () => <MyQualificationForm edit />,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
