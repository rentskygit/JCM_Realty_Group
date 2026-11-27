import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderPage } from "@/components/admin/PlaceholderPage";
import { adminHead } from "@/lib/admin-head";
import { requireModule } from "@/lib/access.functions";
export const Route = createFileRoute("/_authenticated/admin/clients")({
  beforeLoad: () => requireModule({ data: { moduleKey: "clients" } }),
  head: () => adminHead("Clients"),
  component: () => <PlaceholderPage title="Clients" />,
});
