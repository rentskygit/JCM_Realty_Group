import { createFileRoute } from "@tanstack/react-router";
import { requireModule } from "@/lib/access.functions";
import { adminHead } from "@/lib/admin-head";
import { showingClientsFilters } from "@/lib/showings";
import { showingClientsQuery, showingAgentsQuery } from "@/lib/showings-query";
import { StaffShowingsPage } from "@/components/showings/StaffShowingsPage";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
export const Route = createFileRoute("/_authenticated/admin/showings/")({
  beforeLoad: () => requireModule({ data: { moduleKey: "showings" } }),
  head: () => adminHead("Showings"),
  validateSearch: (s) => showingClientsFilters.parse(s),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(showingClientsQuery(deps)),
      context.queryClient.ensureQueryData(showingAgentsQuery),
    ]),
  component: () => (
    <StaffShowingsPage key={JSON.stringify(Route.useSearch())} filters={Route.useSearch()} />
  ),
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
