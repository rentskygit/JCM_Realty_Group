import { canManageProperties } from "@/lib/admin-properties";
import { LAYOUT_MODULES } from "@/lib/module-access";

// Profile.role is populated from verified user_roles by the root AuthProvider.
export function showAdministratorLayout(authenticated: boolean, role: string | null | undefined, loading = false, modules: string[] = []) {
  return authenticated && !loading && (canManageProperties((role ?? "").split(",").map((value) => value.trim())) || modules.some((key) => LAYOUT_MODULES.includes(key)));
}

export function isAdminPage(pathname: string) {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}