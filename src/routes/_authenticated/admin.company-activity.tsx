import { createFileRoute } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { requireModule } from "@/lib/access.functions";
import { activityInput } from "@/lib/company-activity.functions";
import { CompanyActivityPage } from "@/components/admin/CompanyActivityPage";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";

export const Route = createFileRoute("/_authenticated/admin/company-activity")({
  validateSearch: activityInput,
  beforeLoad: () => requireModule({ data: { moduleKey: "company_activity" } }),
  head: () => adminHead("Company activity"),
  component: function CompanyActivityRoute() {
    return <CompanyActivityPage search={Route.useSearch()} />;
  },
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
