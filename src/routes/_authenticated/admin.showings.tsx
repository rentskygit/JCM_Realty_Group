import { createFileRoute, Outlet } from "@tanstack/react-router";
import { requireModule } from "@/lib/access.functions";
export const Route = createFileRoute("/_authenticated/admin/showings")({
  beforeLoad: () => requireModule({ data: { moduleKey: "showings" } }),
  component: Outlet,
});
