import { createFileRoute } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { clientUsersQuery } from "@/lib/qualifications-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { requireModule } from "@/lib/access.functions";
import { AdminQualificationNew } from "@/components/qualifications/AdminQualificationPages";
export const Route = createFileRoute("/_authenticated/admin/qualifications/new")({
  beforeLoad: () => requireModule({ data: { moduleKey: "qualifications" } }),
  head: () => adminHead("New Qualification"),
  loader: ({ context }) => context.queryClient.ensureQueryData(clientUsersQuery),
  component: AdminQualificationNew,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
