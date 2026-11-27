import { createFileRoute, redirect } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { getMyAdminAccess } from "@/lib/access.functions";
import { canManageProperties } from "@/lib/admin-properties";
import { firstModuleRoute } from "@/lib/module-access";
export const Route = createFileRoute("/_authenticated/admin/")({ beforeLoad: async () => { const access = await getMyAdminAccess(); throw redirect({ to: canManageProperties(access.roles) ? "/admin/properties" : firstModuleRoute(access.modules), replace: true }); }, head: () => adminHead("Administration") });