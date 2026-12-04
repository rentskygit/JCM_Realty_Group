import { createFileRoute, redirect } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { getMyAdminAccess } from "@/lib/access.functions";
import { firstModuleRoute } from "@/lib/module-access";
export const Route = createFileRoute("/_authenticated/admin/")({ beforeLoad: async () => { const access = await getMyAdminAccess(); throw redirect({ to: firstModuleRoute(access.modules), replace: true }); }, head: () => adminHead("Administration") });