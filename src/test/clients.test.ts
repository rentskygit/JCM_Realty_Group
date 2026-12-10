import { describe, expect, it } from "vitest";
import { clientsFilters, assignmentInput, formatClientPhone, AGENT_ROLES } from "@/lib/clients";
import { personalInformationSchema, accountEmailError } from "@/lib/profile-account";
describe("Client and profile rules", () => {
  it("formats US E.164 phone numbers", () =>
    expect(formatClientPhone("+16175550123")).toBe("(617) 555-0123"));
  it("preserves international phone numbers", () =>
    expect(formatClientPhone("+442079460123")).toBe("+44 (207) 946-0123"));
  it("shows an empty phone as a dash", () => expect(formatClientPhone(null)).toBe("—"));
  it("supports exactly the required agent roles", () =>
    expect(AGENT_ROLES).toEqual(["super_admin", "admin", "adviser", "manager"]));
  it("defaults to page one and unrestricted filters", () =>
    expect(clientsFilters.parse({})).toEqual({
      search: "",
      status: "all",
      agent: "all",
      property: "all",
      page: 1,
    }));
  it("rejects invalid IDs and invalid statuses", () => {
    expect(clientsFilters.safeParse({ agent: "x" }).success).toBe(false);
    expect(clientsFilters.safeParse({ status: "pending" }).success).toBe(false);
  });
  it("requires a client UUID but permits unassigned agent/property", () => {
    expect(
      assignmentInput.safeParse({
        clientId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        agentId: null,
        propertyId: null,
      }).success,
    ).toBe(true);
    expect(
      assignmentInput.safeParse({ clientId: "bad", agentId: null, propertyId: null }).success,
    ).toBe(false);
  });
  it("requires name, email and valid international phone", () => {
    const good = { name: "Alex", email: "alex@example.test", phone: "+16175550123" };
    expect(personalInformationSchema.safeParse(good).success).toBe(true);
    for (const key of ["name", "email", "phone"])
      expect(personalInformationSchema.safeParse({ ...good, [key]: "" }).success).toBe(false);
    expect(personalInformationSchema.safeParse({ ...good, name: "x".repeat(101) }).success).toBe(
      false,
    );
  });
  it("maps duplicate emails to the requested error", () =>
    expect(accountEmailError({ code: "email_exists", message: "duplicate" })).toBe(
      "This email is already in use.",
    ));
});
