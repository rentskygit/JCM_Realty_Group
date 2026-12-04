import { createFileRoute, Outlet } from "@tanstack/react-router";
import { checkCategoryAdminAccess } from "@/lib/admin.functions";
export const Route = createFileRoute("/_authenticated/admin/categories")({
  beforeLoad: () => checkCategoryAdminAccess(),
  component: Outlet,
});
