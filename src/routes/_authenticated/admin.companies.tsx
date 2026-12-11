import { createFileRoute, redirect } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { getCompanyContext } from "@/lib/companies.functions";
import { CompaniesPage } from "@/components/admin/CompaniesPage";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";

export const Route = createFileRoute("/_authenticated/admin/companies")({
  // Companies is a platform module: only Super Admin can open it.
  beforeLoad: async () => {
    const context = await getCompanyContext();
    if (!context.platform) throw redirect({ to: "/admin" });
  },
  head: () => adminHead("Companies"),
  component: CompaniesPage,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
