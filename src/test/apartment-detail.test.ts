import { describe, expect, it } from "vitest";
import { hasAdminRole, showingAction, sortImages, nextImage } from "@/lib/apartment-detail";

describe("Apartment detail rules", () => {
  it("only recognizes the exact administrator role", () => {
    expect(hasAdminRole("admin")).toBe(true);
    expect(hasAdminRole("client, admin")).toBe(true);
    expect(hasAdminRole("adviser")).toBe(false);
    expect(hasAdminRole("super_admin")).toBe(false);
    expect(hasAdminRole(null)).toBe(false);
  });
  it("sends signed-out showing requests to login", () => {
    expect(showingAction(false)).toBe("login");
  });
  it("keeps signed-in showing requests in the coming-soon state", () => {
    expect(showingAction(true)).toBe("coming-soon");
  });
  it("uses the primary photo before ordered secondary photos", () => {
    expect(sortImages([{ id: "other", is_primary: false, sort_order: 0 }, { id: "primary", is_primary: true, sort_order: 9 }]).map((image) => image.id)).toEqual(["primary", "other"]);
  });
  it("wraps photo navigation in both directions", () => {
    expect(nextImage(4, 1, 5)).toBe(0);
    expect(nextImage(0, -1, 5)).toBe(4);
  });
});