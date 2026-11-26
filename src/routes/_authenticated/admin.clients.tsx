import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderPage } from "@/components/admin/PlaceholderPage";
import { adminHead } from "@/lib/admin-head";
export const Route = createFileRoute("/_authenticated/admin/clients")({
  head: () => adminHead("Clients"),
  component: () => <PlaceholderPage title="Clients" />,
});
