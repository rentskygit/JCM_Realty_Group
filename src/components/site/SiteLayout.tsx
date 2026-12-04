import { Outlet } from "@tanstack/react-router";
import { AdminLayout } from "@/components/AdminLayout";
import { ChatbotWidget } from "@/components/site/ChatbotWidget";
import { useAuth } from "@/hooks/useAuth";
import { showAdministratorLayout } from "@/lib/navigation-layout";

export function SiteLayout() {
  const { user, profile, loading, modules } = useAuth();
  return (
    <>
      {showAdministratorLayout(Boolean(user), profile?.role, loading, modules)
        ? <AdminLayout><Outlet /></AdminLayout>
        : <Outlet />}
      <ChatbotWidget />
    </>
  );
}
