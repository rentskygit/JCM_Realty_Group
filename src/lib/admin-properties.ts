export const ADMIN_PAGE_SIZE = 20;
export function canManageProperties(roles: string[]) {
  return roles.some((role) => role === "admin" || role === "super_admin");
}
export type PropertyFilters = { q?: string; category?: string; status?: string; page?: number };
export function filterPropertyRows<T extends { address: string; city: string | null; zip_code: string; category_id: string | null; status: string }>(rows: T[], filters: PropertyFilters) {
  const term = filters.q?.trim().toLowerCase() || "";
  return rows.filter((row) => (!filters.category || row.category_id === filters.category) && (!filters.status || row.status === filters.status) && (!term || [row.address, row.city, row.zip_code].some((value) => value?.toLowerCase().includes(term))));
}
export function propertyPage<T>(rows: T[], requested = 1) {
  const pages = Math.max(1, Math.ceil(rows.length / ADMIN_PAGE_SIZE));
  const page = Math.max(1, Math.min(pages, Math.floor(requested) || 1));
  return { rows: rows.slice((page - 1) * ADMIN_PAGE_SIZE, page * ADMIN_PAGE_SIZE), page, pages };
}
export function storageObjectPath(path: string, origin: string) {
  if (!/^https?:\/\//i.test(path)) return path.startsWith("/") || path.split("/").includes("..") ? null : path;
  try {
    const url = new URL(path);
    const prefix = "/storage/v1/object/public/property-media/";
    return url.origin === new URL(origin).origin && url.pathname.startsWith(prefix) ? decodeURIComponent(url.pathname.slice(prefix.length)) : null;
  } catch { return null; }
}