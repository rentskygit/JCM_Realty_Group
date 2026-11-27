import { createFileRoute, redirect } from "@tanstack/react-router";
import { qualificationHead } from "@/lib/qualification-head";
import { myQualificationQuery } from "@/lib/qualifications-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { MyQualificationForm } from "@/components/qualifications/QualificationPages";
export const Route = createFileRoute("/_authenticated/qualifications/new")({
  head: () => qualificationHead("Start Qualification"),
  loader: async ({ context }) => {
    const q = await context.queryClient.ensureQueryData(myQualificationQuery);
    if (q) throw redirect({ to: "/qualifications/$id/edit", params: { id: q.id } });
  },
  component: () => <MyQualificationForm />,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
