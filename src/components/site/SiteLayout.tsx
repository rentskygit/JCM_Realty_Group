import { Outlet } from "@tanstack/react-router";
import { AdminLayout } from "@/components/AdminLayout";
import { useAuth } from "@/hooks/useAuth";
import { showAdministratorLayout } from "@/lib/navigation-layout";

export function SiteLayout() {
  const { user, profile, loading } = useAuth();
  return showAdministratorLayout(Boolean(user), profile?.role, loading)
    ? <AdminLayout><Outlet /></AdminLayout>
    : <Outlet />;
}