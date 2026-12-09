import { createFileRoute } from "@tanstack/react-router";
import { ClientsPage } from "@/components/admin/ClientsPage";
import { adminHead } from "@/lib/admin-head";
import { requireModule } from "@/lib/access.functions";
import { clientsSearch, type ClientsSearch } from "@/lib/clients";
import { clientsQuery, agentsQuery, clientPropertiesQuery } from "@/lib/clients-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";

function splitSearch({ view, ...filters }: ClientsSearch) {
  return { view, filters };
}

export const Route = createFileRoute("/_authenticated/admin/clients")({
  beforeLoad: () => requireModule({ data: { moduleKey: "clients" } }),
  head: () => adminHead("Client Management"),
  validateSearch: (s) => clientsSearch.parse(s),
  // Abrir o cerrar un cliente (?view=) no vuelve a cargar la lista.
  loaderDeps: ({ search }) => splitSearch(search).filters,
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(clientsQuery(deps)),
      context.queryClient.ensureQueryData(agentsQuery),
      context.queryClient.ensureQueryData(clientPropertiesQuery),
    ]),
  component: () => {
    const { view, filters } = splitSearch(Route.useSearch());
    return <ClientsPage key={JSON.stringify(filters)} filters={filters} view={view} />;
  },
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
