import { canManageProperties } from "@/lib/admin-properties";

// Profile.role is populated from verified user_roles by the root AuthProvider.
export function showAdministratorLayout(authenticated: boolean, role: string | null | undefined, loading = false) {
  return authenticated && !loading && canManageProperties((role ?? "").split(",").map((value) => value.trim()));
}

export function isAdminPage(pathname: string) {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}