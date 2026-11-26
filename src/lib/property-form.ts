import { z } from "zod";

export function propertySlug(address: string) {
  return address.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
const text = (max: number) => z.string().trim().max(max);
const optionalId = z.union([z.string().uuid(), z.literal("")]);
const amount = z.number({ error: "Enter an amount" }).finite().min(0).max(100000000).refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.00001, "Use at most two decimal places");
export const propertyFormSchema = z.object({
  category_id: z.string().uuid({ message: "Select a category" }),
  address: text(300).min(1, "Address is required"),
  city: text(100), state: text(50), zip_code: z.string().regex(/^\d{5}$/, "Enter a 5-digit ZIP code"),
  unit_type: text(100).min(1, "Unit type is required"),
  slug: text(350).regex(/^(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/, "Use lowercase letters, numbers and hyphens"),
  bathrooms: text(50), square_feet: z.number({ error: "Enter square feet" }).int().positive("Square feet must be greater than zero").max(10000000),
  virtual_tour_url: z.union([z.literal(""), text(2048).url("Enter a valid URL").refine((url) => /^https?:\/\//i.test(url), "Use an http or https URL")]),
  rent: amount, deposit: amount,
  available_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select an available date").refine((value) => {
    const date = new Date(`${value}T12:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Select a valid date"),
  lease_term_id: optionalId, parking_type_id: optionalId, parking_spot: text(100), cooling_system_id: optionalId, heating_system_id: optionalId, laundry_id: optionalId,
  amenities: z.array(z.string().uuid()).max(200), utilities: z.array(z.string().uuid()).max(200),
  pet_friendly: z.boolean(), max_pets: z.number().int().min(0).max(100), allow_cats: z.boolean(), allow_small_dogs: z.boolean(),
  small_dog_max_weight: z.number().int().min(0).max(1000), allow_large_dogs: z.boolean(),
  income_to_rent_ratio: z.number().int().positive().max(100), allow_eviction_older_than_5_years: z.boolean(),
  description: text(20000), restrictions: text(10000), internal_restrictions: text(10000), status: z.enum(["active", "inactive"]),
}).superRefine((value, ctx) => {
  if (!value.slug && !propertySlug(value.address)) ctx.addIssue({ code: "custom", path: ["address"], message: "Enter an address with letters or numbers" });
  if (value.allow_small_dogs && value.small_dog_max_weight <= 0) ctx.addIssue({ code: "custom", path: ["small_dog_max_weight"], message: "Enter a positive maximum weight" });
});
export type PropertyFormValues = z.infer<typeof propertyFormSchema>;
export const propertyDefaults: Partial<PropertyFormValues> = {
  category_id: "", address: "", city: "", state: "MA", zip_code: "", unit_type: "", slug: "", bathrooms: "", virtual_tour_url: "", available_date: "",
  lease_term_id: "", parking_type_id: "", parking_spot: "", cooling_system_id: "", heating_system_id: "", laundry_id: "", amenities: [], utilities: [],
  pet_friendly: false, max_pets: 0, allow_cats: false, allow_small_dogs: false, small_dog_max_weight: 0, allow_large_dogs: false,
  income_to_rent_ratio: 3, allow_eviction_older_than_5_years: false, description: "", restrictions: "", internal_restrictions: "", status: "active",
};
export function propertyPayload(values: PropertyFormValues) {
  const { amenities, utilities, ...fields } = propertyFormSchema.parse(values);
  return {
    amenities: [...new Set(amenities)], utilities: [...new Set(utilities)],
    payload: { ...fields, slug: fields.slug || propertySlug(fields.address),
      lease_term_id: fields.lease_term_id || null, parking_type_id: fields.parking_type_id || null,
      cooling_system_id: fields.cooling_system_id || null, heating_system_id: fields.heating_system_id || null, laundry_id: fields.laundry_id || null,
      small_dog_max_weight: fields.allow_small_dogs ? fields.small_dog_max_weight : null,
    },
  };
}
export type PropertyOption = { id: string; name: string; group_name: string; is_active: boolean | null };
export function validatePropertyOptions(values: PropertyFormValues, categories: { id: string }[], options: PropertyOption[]) {
  if (!categories.some((category) => category.id === values.category_id)) throw new Error("Select an existing category.");
  const groups = { lease_term_id: "lease_term", parking_type_id: "parking_type", cooling_system_id: "cooling_system", heating_system_id: "heating_system", laundry_id: "laundry" } as const;
  for (const [field, group] of Object.entries(groups)) {
    const id = values[field as keyof typeof groups];
    if (id && !options.some((option) => option.id === id && option.group_name === group)) throw new Error("A selected feature is no longer available. Reload the form.");
  }
  for (const [ids, group] of [[values.amenities, "amenity"], [values.utilities, "utility"]] as const) {
    if (ids.some((id) => !options.some((option) => option.id === id && option.group_name === group))) throw new Error("A selected amenity or utility is no longer available. Reload the form.");
  }
}