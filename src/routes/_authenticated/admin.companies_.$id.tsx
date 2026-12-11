import { createFileRoute, redirect } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { getCompanyContext } from "@/lib/companies.functions";
import { CompanyDetailPage } from "@/components/admin/CompanyDetailPage";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";

export const Route = createFileRoute("/_authenticated/admin/companies_/$id")({
  // Ficha de empresa: solo Super Admin.
  beforeLoad: async () => {
    const context = await getCompanyContext();
    if (!context.platform) throw redirect({ to: "/admin" });
  },
  head: () => adminHead("Company"),
  component: function CompanyDetailRoute() {
    return <CompanyDetailPage id={Route.useParams().id} />;
  },
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
