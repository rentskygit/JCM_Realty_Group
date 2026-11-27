import { describe, expect, it } from "vitest";
import { firstModuleRoute, roleSlug, effectiveModules, moduleOverrides } from "@/lib/module-access";
import { showAdministratorLayout } from "@/lib/navigation-layout";
import { userInput } from "@/lib/access-validation";
describe("dynamic module rules", () => {
  it.each(["clients", "qualifications", "applications", "showings", "users", "roles"])(
    "shows the shared layout for %s access",
    (key) => expect(showAdministratorLayout(true, "client", false, [key])).toBe(true),
  );
  it("does not show it for showings_all alone", () =>
    expect(showAdministratorLayout(true, "client", false, ["showings_all"])).toBe(false));
  it("does not grant layout access before verification", () =>
    expect(showAdministratorLayout(true, "manager", true, ["users"])).toBe(false));
  it("keeps guests on the public layout", () =>
    expect(showAdministratorLayout(false, "admin", false, ["roles"])).toBe(false));
  it("redirects to the first permitted menu module", () => {
    expect(firstModuleRoute(["showings", "clients"])).toBe("/admin/clients");
    expect(firstModuleRoute(["roles"])).toBe("/admin/roles");
    expect(firstModuleRoute(["qualifications"])).toBe("/admin/qualifications");
  });
  it("generates lowercase underscore slugs from names", () =>
    expect(roleSlug("  Gestión de Clientes  ")).toBe("gestion_de_clientes"));
  it("lets a deny override role access", () =>
    expect(
      effectiveModules(["clients"], [{ module_key: "clients", granted: false }], ["clients"]),
    ).toEqual([]));
  it("lets a grant add access not supplied by roles", () =>
    expect(effectiveModules([], [{ module_key: "showings", granted: true }], ["showings"])).toEqual(
      ["showings"],
    ));
  it("stores only differences from role permissions", () =>
    expect(
      moduleOverrides(
        ["clients", "showings"],
        ["clients", "users"],
        ["clients", "showings", "users", "roles"],
      ),
    ).toEqual([
      { module_key: "showings", granted: false },
      { module_key: "users", granted: true },
    ]));
  const input = {
    name: "Test",
    email: "test@example.test",
    phone: "+16175550123",
    roles: ["client"],
    modules: [],
    password: "12345678",
    confirm: "12345678",
  };
  it("requires at least eight characters when creating users", () => {
    expect(userInput.safeParse({ ...input, password: "1234567", confirm: "1234567" }).success).toBe(
      false,
    );
    expect(userInput.safeParse(input).success).toBe(true);
  });
  it("requires matching password confirmation", () =>
    expect(userInput.safeParse({ ...input, confirm: "different" }).success).toBe(false));
  it("does not require a new password while editing", () =>
    expect(
      userInput.safeParse({
        ...input,
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        password: "",
        confirm: "",
      }).success,
    ).toBe(true));
});
