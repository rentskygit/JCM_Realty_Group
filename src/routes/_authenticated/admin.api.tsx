import { createFileRoute } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { checkApiAccess } from "@/lib/api-keys.functions";
import { ApiKeysPage } from "@/components/admin/ApiKeysPage";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";

// Módulo API: solo el dueño de la compañía y el Super Admin.
export const Route = createFileRoute("/_authenticated/admin/api")({
  beforeLoad: () => checkApiAccess(),
  head: () => adminHead("API"),
  component: ApiKeysPage,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
