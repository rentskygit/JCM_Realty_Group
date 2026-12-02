import { createFileRoute, redirect } from "@tanstack/react-router";
import { qualificationHead } from "@/lib/qualification-head";
import { myApplicationQuery } from "@/lib/applications-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { MyApplicationForm } from "@/components/applications/ApplicationPages";
export const Route = createFileRoute("/_authenticated/applications/new")({
  head: () => qualificationHead("Start Application"),
  loader: async ({ context }) => {
    const a = await context.queryClient.ensureQueryData(myApplicationQuery);
    if (a) throw redirect({ to: "/applications/$id/edit", params: { id: a.id } });
  },
  component: () => <MyApplicationForm />,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
