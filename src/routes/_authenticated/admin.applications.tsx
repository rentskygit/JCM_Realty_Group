import { createFileRoute, Outlet } from "@tanstack/react-router";
import { requireModule } from "@/lib/access.functions";
export const Route = createFileRoute("/_authenticated/admin/applications")({
  beforeLoad: () => requireModule({ data: { moduleKey: "applications" } }),
  component: Outlet,
});
