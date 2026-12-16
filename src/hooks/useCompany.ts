import { useCallback, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";
import { getCompanyContext } from "@/lib/companies.functions";
import { COMPANY_EVENT, readSelectedCompany, writeSelectedCompany } from "@/lib/company";

function subscribe(callback: () => void) {
  window.addEventListener(COMPANY_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(COMPANY_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
// Company chosen by Super Admin in the selector (null = All companies).
export function useSelectedCompany() {
  const { isSuperAdmin } = useAuth();
  const selected = useSyncExternalStore(subscribe, readSelectedCompany, () => null);
  return isSuperAdmin ? selected : null;
}
// True while Super Admin sees every company at once: lists then show a Company column.
export function useAllCompanies() {
  const { isSuperAdmin } = useAuth();
  return useSelectedCompany() === null && isSuperAdmin;
}
export function useCompanyContext() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["company-context", user?.id ?? null],
    queryFn: () => getCompanyContext(),
    enabled: Boolean(user),
    staleTime: 5 * 60 * 1000,
  });
}
// The selection applies to every module at once, so all loaded data is refreshed.
export function useSwitchCompany() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useCallback(
    async (id: string | null) => {
      if (readSelectedCompany() === id) return;
      writeSelectedCompany(id);
      await queryClient.cancelQueries();
      // Se recarga la página completa al instante: así todos los módulos, filtros y formularios
      // abiertos quedan con los datos de la compañía elegida.
      // Si estaba dentro de un registro (p. ej. /admin/properties/<id>/edit), vuelve al listado,
      // porque ese registro puede no pertenecer a la compañía nueva.
      const parts = window.location.pathname.split("/").filter(Boolean);
      if (parts[0] === "admin" && parts.length > 2) window.location.assign(`/admin/${parts[1]}`);
      else window.location.reload();
    },
    [queryClient, router],
  );
}
