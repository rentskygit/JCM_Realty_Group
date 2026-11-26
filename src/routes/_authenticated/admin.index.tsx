import { createFileRoute, redirect } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
export const Route = createFileRoute("/_authenticated/admin/")({ beforeLoad: () => { throw redirect({ to: "/admin/properties" }); }, head: () => adminHead("Administration") });