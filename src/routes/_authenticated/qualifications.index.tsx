import { createFileRoute } from "@tanstack/react-router";
import { qualificationHead } from "@/lib/qualification-head";
import { myQualificationQuery } from "@/lib/qualifications-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { MyQualifications } from "@/components/qualifications/QualificationPages";
export const Route = createFileRoute("/_authenticated/qualifications/")({
  head: () => qualificationHead("My Qualifications"),
  loader: ({ context }) => context.queryClient.ensureQueryData(myQualificationQuery),
  component: MyQualifications,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
