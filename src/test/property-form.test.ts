import { describe, expect, it } from "vitest";
import { propertyDefaults, propertyFormSchema, propertyPayload, propertySlug, validatePropertyOptions } from "@/lib/property-form";

const category = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const option = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const valid = { ...propertyDefaults, category_id: category, address: "10 José Street", zip_code: "02118", unit_type: "2 bedrooms", square_feet: 900, rent: 2000, deposit: 2000, available_date: "2026-11-26" };
describe("property form rules", () => {
  it("requires category, address, ZIP, unit, square feet, rent, deposit and available date", () => {
    for (const field of ["category_id", "address", "zip_code", "unit_type", "square_feet", "rent", "deposit", "available_date"]) {
      expect(propertyFormSchema.safeParse({ ...valid, [field]: undefined }).success).toBe(false);
    }
    expect(propertyFormSchema.safeParse(valid).success).toBe(true);
  });
  it("requires exactly five ZIP digits", () => {
    expect(propertyFormSchema.safeParse({ ...valid, zip_code: "0211" }).success).toBe(false);
    expect(propertyFormSchema.safeParse({ ...valid, zip_code: "02118" }).success).toBe(true);
  });
  it("generates lowercase hyphenated slugs without accents and preserves edits", () => {
    expect(propertySlug("10 José Street")).toBe("10-jose-street");
    expect(propertyPayload(propertyFormSchema.parse(valid)).payload.slug).toBe("10-jose-street");
    expect(propertyPayload(propertyFormSchema.parse({ ...valid, slug: "custom-unit" })).payload.slug).toBe("custom-unit");
  });
  it("defaults to MA, active, and an income ratio of 3", () => {
    expect(propertyDefaults.state).toBe("MA"); expect(propertyDefaults.status).toBe("active"); expect(propertyDefaults.income_to_rent_ratio).toBe(3);
  });
  it("keeps the Supabase date format and rejects impossible dates", () => {
    expect(propertyPayload(propertyFormSchema.parse(valid)).payload.available_date).toBe("2026-11-26");
    expect(propertyFormSchema.safeParse({ ...valid, available_date: "2026-02-30" }).success).toBe(false);
  });
  it("requires a weight only when small dogs are allowed", () => {
    expect(propertyFormSchema.safeParse({ ...valid, allow_small_dogs: true, small_dog_max_weight: 0 }).success).toBe(false);
    expect(propertyFormSchema.safeParse({ ...valid, allow_small_dogs: true, small_dog_max_weight: 25 }).success).toBe(true);
    expect(propertyPayload(propertyFormSchema.parse(valid)).payload.small_dog_max_weight).toBeNull();
  });
  it("rejects unsafe tour URLs and negative pricing", () => {
    expect(propertyFormSchema.safeParse({ ...valid, virtual_tour_url: "javascript:alert(1)" }).success).toBe(false);
    expect(propertyFormSchema.safeParse({ ...valid, rent: -1 }).success).toBe(false);
    expect(propertyFormSchema.safeParse({ ...valid, deposit: -1 }).success).toBe(false);
  });
  it("validates the option group and preserves separate amenities and utilities", () => {
    const values = propertyFormSchema.parse({ ...valid, amenities: [option, option] });
    expect(propertyPayload(values).amenities).toEqual([option]); expect(propertyPayload(values).utilities).toEqual([]);
    expect(() => validatePropertyOptions(values, [{ id: category }], [{ id: option, name: "Water", group_name: "utility", is_active: true }])).toThrow();
    expect(() => validatePropertyOptions(values, [{ id: category }], [{ id: option, name: "Elevator", group_name: "amenity", is_active: true }])).not.toThrow();
  });
});