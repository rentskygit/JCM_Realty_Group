import { createFileRoute, redirect } from "@tanstack/react-router";
import { defaultClientsFilters } from "@/lib/clients";

// Enlace antiguo de la ficha: ahora el cliente se abre dentro de la página de Clients.
export const Route = createFileRoute("/_authenticated/admin/clients_/$id")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/admin/clients", search: { ...defaultClientsFilters, view: params.id } });
  },
});
