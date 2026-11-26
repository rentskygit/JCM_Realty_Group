import { describe, expect, it } from "vitest";
import { categorySchema, categoryDefaults, categorySlug, categoryPayload, categoryWriteError } from "@/lib/category-form";

describe("category rules", () => {
  it("requires a category name", () => {
    expect(categorySchema.safeParse({ ...categoryDefaults, name: " " }).success).toBe(false);
    expect(categorySchema.safeParse({ ...categoryDefaults, name: "Apartments" }).success).toBe(true);
  });
  it("defaults the icon to bi-house", () => { expect(categorySchema.parse({ name: "Apartments" }).icon).toBe("bi-house"); });
  it("defaults sort order to zero", () => { expect(categorySchema.parse({ name: "Apartments" }).sort_order).toBe(0); });
  it("defaults active to true", () => { expect(categorySchema.parse({ name: "Apartments" }).is_active).toBe(true); });
  it("generates the category URL from its name", () => {
    expect(categorySlug("  José's Apartments & Homes  ")).toBe("jose-s-apartments-homes");
    expect(categoryPayload(categorySchema.parse({ name: "Two Bedrooms" })).slug).toBe("two-bedrooms");
  });
  it("allows an optional description and persists all editable fields", () => {
    expect(categoryPayload(categorySchema.parse({ name: "Studio" })).description).toBeNull();
    expect(categoryPayload(categorySchema.parse({ name: "Studio", icon: "bi-building", description: "Small units", sort_order: 4, is_active: false }))).toEqual({ name: "Studio", slug: "studio", icon: "bi-building", description: "Small units", sort_order: 4, is_active: false });
  });
  it("reports category references and slug conflicts without suppressing failures", () => {
    expect(categoryWriteError("23503")).toContain("Move them to another category first");
    expect(categoryWriteError("23505")).toContain("already exists");
  });
});