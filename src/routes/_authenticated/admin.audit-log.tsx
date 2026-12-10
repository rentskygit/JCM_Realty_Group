import { createFileRoute, redirect } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { auditFilters } from "@/lib/audit";
import { auditLogQuery } from "@/lib/audit-query";
import { getCompanyContext } from "@/lib/companies.functions";
import { AuditLogPage } from "@/components/admin/AuditLogPage";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";

export const Route = createFileRoute("/_authenticated/admin/audit-log")({
  validateSearch: auditFilters,
  loaderDeps: ({ search }) => search,
  // The audit log is a platform module: only Super Admin can open it.
  beforeLoad: async () => {
    const context = await getCompanyContext();
    if (!context.platform) throw redirect({ to: "/admin" });
  },
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(auditLogQuery(deps)),
  head: () => adminHead("Audit log"),
  component: function AuditLogRoute() {
    return <AuditLogPage filters={Route.useSearch()} />;
  },
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
