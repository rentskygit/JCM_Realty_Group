import { createFileRoute, Outlet } from "@tanstack/react-router";
import { qualificationQuery } from "@/lib/qualifications-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { requireModule } from "@/lib/access.functions";
export const Route = createFileRoute("/_authenticated/admin/qualifications/$id")({
  beforeLoad: () => requireModule({ data: { moduleKey: "qualifications" } }),
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(qualificationQuery(params.id)),
  component: Outlet,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
