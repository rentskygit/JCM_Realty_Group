import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { getActivationStatus } from "@/lib/client-account.functions";

// Cuentas activas ya confirmadas en esta sesión del navegador (evita consultar en cada página).
const activeUsers = new Set<string>();

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw redirect({ to: "/login" });
    // Cuenta creada por el equipo de JCM (Airtable): debe confirmar email y actualizar sus datos primero.
    if (location.pathname !== "/activate" && !activeUsers.has(user.id)) {
      const status = await getActivationStatus().catch(() => ({ pending: false as const }));
      if (status.pending) throw redirect({ to: "/activate" });
      activeUsers.add(user.id);
    }
  },
  pendingComponent: () => <div className="flex min-h-screen items-center justify-center" role="status">Loading…</div>,
  component: Outlet,
});
