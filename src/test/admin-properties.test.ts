import { describe, expect, it } from "vitest";
import { canManageProperties, filterPropertyRows, propertyPage, storageObjectPath } from "@/lib/admin-properties";
describe("Admin property rules", () => {
  it("allows admin and protected super-admin roles only", () => {
    expect(canManageProperties(["admin"])).toBe(true);
    expect(canManageProperties(["super_admin"])).toBe(true);
    expect(canManageProperties(["client", "adviser"])).toBe(false);
    expect(canManageProperties([])).toBe(false);
  });
  const rows = [{ address: "100 Cambridge Street", city: "Boston", zip_code: "02114", category_id: "two", status: "active" }, { address: "55 Fruit Street", city: "Boston", zip_code: "02115", category_id: "one", status: "inactive" }];
  it("searches address, city, and ZIP", () => {
    expect(filterPropertyRows(rows, { q: "CAMBRIDGE" })).toEqual([rows[0]]);
    expect(filterPropertyRows(rows, { q: "Boston" })).toHaveLength(2);
    expect(filterPropertyRows(rows, { q: "02115" })).toEqual([rows[1]]);
  });
  it("combines category and status filters", () => {
    expect(filterPropertyRows(rows, { category: "two", status: "active" })).toEqual([rows[0]]);
    expect(filterPropertyRows(rows, { category: "two", status: "inactive" })).toEqual([]);
  });
  it("displays 20 rows per page and clamps stale pages", () => {
    const rows = Array.from({ length: 21 }, (_, i) => i);
    expect(propertyPage(rows, 1).rows).toHaveLength(20);
    expect(propertyPage(rows, 2).rows).toEqual([20]);
    expect(propertyPage(rows, 5).page).toBe(2);
  });
  it("only deletes media from the property bucket on this service", () => {
    expect(storageObjectPath("property/photo.jpg", "https://example.com")).toBe("property/photo.jpg");
    expect(storageObjectPath("https://example.com/storage/v1/object/public/property-media/a.jpg", "https://example.com")).toBe("a.jpg");
    expect(storageObjectPath("https://other.com/a.jpg", "https://example.com")).toBe(null);
    expect(storageObjectPath("../a.jpg", "https://example.com")).toBe(null);
  });
});