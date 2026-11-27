import { createFileRoute, Outlet } from "@tanstack/react-router";
import { requireModule } from "@/lib/access.functions";
export const Route = createFileRoute("/_authenticated/admin/qualifications")({
  beforeLoad: () => requireModule({ data: { moduleKey: "qualifications" } }),
  component: Outlet,
});
