import { createFileRoute } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { qualificationsQuery } from "@/lib/qualifications-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
import { requireModule } from "@/lib/access.functions";
import { qualificationFilters } from "@/lib/qualification-validation";
import { AllQualifications } from "@/components/qualifications/AdminQualificationPages";
export const Route = createFileRoute("/_authenticated/admin/qualifications/")({
  beforeLoad: () => requireModule({ data: { moduleKey: "qualifications" } }),
  head: () => adminHead("All Qualifications"),
  validateSearch: (search) =>
    qualificationFilters.parse({ ...search, page: search["page"] ? Number(search["page"]) : 1 }),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(qualificationsQuery(deps)),
  component: () => <AllQualifications filters={Route.useSearch()} />,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
