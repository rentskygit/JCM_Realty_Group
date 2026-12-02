import { createFileRoute, Outlet } from "@tanstack/react-router";
import { applicationQuery } from "@/lib/applications-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { requireModule } from "@/lib/access.functions";
export const Route = createFileRoute("/_authenticated/admin/applications/$id")({
  beforeLoad: () => requireModule({ data: { moduleKey: "applications" } }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(applicationQuery(params.id)),
  component: Outlet,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
