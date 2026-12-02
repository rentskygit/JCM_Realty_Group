import { createFileRoute } from "@tanstack/react-router";
import { qualificationHead } from "@/lib/qualification-head";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { MyApplicationForm } from "@/components/applications/ApplicationPages";
export const Route = createFileRoute("/_authenticated/applications/$id/edit")({
  head: () => qualificationHead("Edit My Application"),
  component: () => <MyApplicationForm edit />,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
