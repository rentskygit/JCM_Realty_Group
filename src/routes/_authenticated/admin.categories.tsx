import { createFileRoute } from "@tanstack/react-router";
import { AdminPlaceholder } from "@/components/admin/AdminPlaceholder";
import { adminHead } from "@/lib/admin-head";
export const Route = createFileRoute("/_authenticated/admin/categories")({
  head: () => adminHead("Categories"),
  component: () => <AdminPlaceholder title="Categories" />,
});
