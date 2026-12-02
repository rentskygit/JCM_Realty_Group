import { createFileRoute } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { applicationsQuery } from "@/lib/applications-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { requireModule } from "@/lib/access.functions";
import { applicationFilters } from "@/lib/application-validation";
import { AllApplications } from "@/components/applications/AdminApplicationPages";
export const Route = createFileRoute("/_authenticated/admin/applications/")({
  beforeLoad: () => requireModule({ data: { moduleKey: "applications" } }),
  head: () => adminHead("All Applications"),
  validateSearch: (search) =>
    applicationFilters.parse({ ...search, page: search["page"] ? Number(search["page"]) : 1 }),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(applicationsQuery(deps)),
  component: () => <AllApplications filters={Route.useSearch()} />,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
