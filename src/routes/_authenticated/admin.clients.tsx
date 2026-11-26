import { createFileRoute } from "@tanstack/react-router";
import { AdminPlaceholder } from "@/components/admin/AdminPlaceholder";
import { adminHead } from "@/lib/admin-head";
export const Route = createFileRoute("/_authenticated/admin/clients")({
  head: () => adminHead("Clients"),
  component: () => <AdminPlaceholder title="Clients" />,
});
