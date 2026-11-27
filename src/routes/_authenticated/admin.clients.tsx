import { createFileRoute } from "@tanstack/react-router";
import { ClientsPage } from "@/components/admin/ClientsPage";
import { adminHead } from "@/lib/admin-head";
import { requireModule } from "@/lib/access.functions";
import { clientsFilters } from "@/lib/clients";
import { clientsQuery, agentsQuery, clientPropertiesQuery } from "@/lib/clients-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
export const Route = createFileRoute("/_authenticated/admin/clients")({
  beforeLoad: () => requireModule({ data: { moduleKey: "clients" } }),
  head: () => adminHead("Client Management"),
  validateSearch: (s) => clientsFilters.parse(s),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(clientsQuery(deps)),
      context.queryClient.ensureQueryData(agentsQuery),
      context.queryClient.ensureQueryData(clientPropertiesQuery),
    ]),
  component: () => (
    <ClientsPage key={JSON.stringify(Route.useSearch())} filters={Route.useSearch()} />
  ),
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
