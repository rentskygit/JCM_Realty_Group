import { describe, expect, it } from "vitest";
import { isAdminPage, showAdministratorLayout } from "@/lib/navigation-layout";

describe("navigation layout rules", () => {
  it("shows administrator navigation for a signed-in admin", () => {
    expect(showAdministratorLayout(true, "admin")).toBe(true);
    expect(showAdministratorLayout(true, "client, admin")).toBe(true);
  });
  it("shows administrator navigation for a verified super-admin role", () => {
    expect(showAdministratorLayout(true, "super_admin")).toBe(true);
  });
  it("keeps public navigation for clients", () => {
    expect(showAdministratorLayout(true, "client")).toBe(false);
  });
  it("keeps public navigation for guests even with stale profile data", () => {
    expect(showAdministratorLayout(false, "admin")).toBe(false);
  });
  it("does not switch to administrator navigation before account loading completes", () => {
    expect(showAdministratorLayout(true, "admin", true)).toBe(false);
  });
  it("limits the Administration label to admin URLs", () => {
    expect(isAdminPage("/admin")).toBe(true);
    expect(isAdminPage("/admin/properties/new")).toBe(true);
    expect(isAdminPage("/")).toBe(false);
    expect(isAdminPage("/apartments")).toBe(false);
    expect(isAdminPage("/administrator")).toBe(false);
  });
});