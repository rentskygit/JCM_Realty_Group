export function hasAdminRole(role: string | null | undefined) {
  return role?.split(",").some((value) => ["admin", "super_admin"].includes(value.trim())) ?? false;
}

export function showingAction(signedIn: boolean) {
  return signedIn ? "coming-soon" : "login";
}

export function formatMoney(value: number | null) {
  return value == null ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
}

export function formatAvailable(value: string | null) {
  if (!value) return "Now";
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function sortImages<T extends { is_primary: boolean | null; sort_order: number | null }>(images: T[]) {
  return [...images].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || (a.sort_order ?? 0) - (b.sort_order ?? 0));
}

export function nextImage(index: number, direction: number, count: number) {
  return count > 0 ? (index + direction + count) % count : 0;
}