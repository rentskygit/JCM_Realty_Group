import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { requireModule } from "@/lib/access.functions";
import { adminHead } from "@/lib/admin-head";
import { clientShowingsFilters } from "@/lib/showings";
import { clientShowingsQuery, showingPropertiesQuery } from "@/lib/showings-query";
import { ClientShowingsPage } from "@/components/showings/ClientShowingsPage";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
export const Route = createFileRoute("/_authenticated/admin/showings/$userId")({
  beforeLoad: () => requireModule({ data: { moduleKey: "showings" } }),
  head: () => adminHead("Client Showings"),
  validateSearch: (s) => clientShowingsFilters.parse(s),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(clientShowingsQuery(z.uuid().parse(params.userId), deps)),
      context.queryClient.ensureQueryData(showingPropertiesQuery),
    ]),
  component: () => (
    <ClientShowingsPage
      key={`${Route.useParams().userId}:${JSON.stringify(Route.useSearch())}`}
      userId={Route.useParams().userId}
      filters={Route.useSearch()}
    />
  ),
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
