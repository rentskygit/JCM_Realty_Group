// Selected company for Super Admin ("Viewing: All companies / {company}").
// Client-safe: the server only honours the value for platform administrators.
export const COMPANY_HEADER = "x-company-id";
export const COMPANY_STORAGE_KEY = "jcm.company";
export const COMPANY_EVENT = "jcm:company-changed";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isCompanyId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}
export function readSelectedCompany(): string | null {
  try {
    const value = localStorage.getItem(COMPANY_STORAGE_KEY);
    return isCompanyId(value) ? value : null;
  } catch {
    return null;
  }
}
export function writeSelectedCompany(id: string | null) {
  try {
    if (id && isCompanyId(id)) localStorage.setItem(COMPANY_STORAGE_KEY, id);
    else localStorage.removeItem(COMPANY_STORAGE_KEY);
  } catch {
    /* no storage: the selection lasts for this page only */
  }
  window.dispatchEvent(new Event(COMPANY_EVENT));
}
// Never trust a company sent by the browser: only a platform administrator may choose one.
export function effectiveCompany(
  platform: boolean,
  membership: string | null,
  requested: string | null,
): { allowed: boolean; companyId: string | null } {
  if (platform) return { allowed: true, companyId: isCompanyId(requested) ? requested : null };
  return { allowed: Boolean(membership), companyId: membership };
}
export const NO_COMPANY_SELECTED = "Select a company in the top selector first.";
