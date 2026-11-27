import { createFileRoute, Outlet } from "@tanstack/react-router";
import { checkPropertyAdminAccess } from "@/lib/admin.functions";
export const Route = createFileRoute("/_authenticated/admin/properties")({
  beforeLoad: () => checkPropertyAdminAccess(),
  component: () => <Outlet />,
});