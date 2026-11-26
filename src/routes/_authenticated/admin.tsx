import { createFileRoute, redirect } from "@tanstack/react-router";
import { toast } from "sonner";
import { AdminLayout } from "@/components/AdminLayout";
import { checkAdminAccess } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async () => {
    const allowed = await checkAdminAccess();
    if (!allowed) {
      toast.error("Admin access required");
      throw redirect({ to: "/dashboard", replace: true });
    }
  },
  component: AdminLayout,
});