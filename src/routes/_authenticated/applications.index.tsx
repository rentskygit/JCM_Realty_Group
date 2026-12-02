import { createFileRoute } from "@tanstack/react-router";
import { qualificationHead } from "@/lib/qualification-head";
import { myApplicationQuery } from "@/lib/applications-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { MyApplications } from "@/components/applications/ApplicationPages";
export const Route = createFileRoute("/_authenticated/applications/")({
  head: () => qualificationHead("My Application"),
  loader: ({ context }) => context.queryClient.ensureQueryData(myApplicationQuery),
  component: MyApplications,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
