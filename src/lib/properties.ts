import { supabase } from "@/integrations/supabase/client";

export type ApartmentCard = {
  id: string;
  slug: string;
  address: string;
  city: string | null;
  state: string | null;
  zip_code: string;
  unit_type: string;
  rent: number | null;
  bathrooms: string | null;
  available_date: string | null;
  category_id: string | null;
  category_name: string | null;
  image_url: string | null;
  amenities: string[];
  latitude: number | null;
  longitude: number | null;
};

export type CategoryCount = { id: string; name: string; slug: string; count: number };

const IMAGE_BUCKET = "property-media";

export function resolveImageUrl(path: string | null | undefined, bucket = IMAGE_BUCKET): string | null {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

function coordinate(value: unknown) {
  const n = value === null || value === undefined || value === "" ? NaN : Number(value);
  return Number.isFinite(n) ? n : null;
}

export async function fetchActiveApartments(): Promise<ApartmentCard[]> {
  const { data, error } = await supabase
    .from("properties")
    .select(
      `id, slug, address, city, state, zip_code, unit_type, rent, bathrooms, available_date, category_id, latitude, longitude,
       property_categories ( name ),
       property_images ( image_path, is_primary, sort_order ),
       property_amenities ( property_options ( name ) )`,
    )
    .eq("status", "active")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((p: any) => {
    const imgs = [...(p.property_images ?? [])].sort(
      (a: any, b: any) => Number(b.is_primary) - Number(a.is_primary) || (a.sort_order ?? 0) - (b.sort_order ?? 0),
    );
    return {
      id: p.id,
      slug: p.slug,
      address: p.address,
      city: p.city,
      state: p.state,
      zip_code: p.zip_code,
      unit_type: p.unit_type,
      rent: p.rent,
      bathrooms: p.bathrooms,
      available_date: p.available_date,
      category_id: p.category_id,
      category_name: p.property_categories?.name ?? null,
      image_url: resolveImageUrl(imgs[0]?.image_path),
      latitude: coordinate(p.latitude),
      longitude: coordinate(p.longitude),
      amenities: (p.property_amenities ?? [])
        .map((a: any) => a.property_options?.name)
        .filter(Boolean),
    };
  });
}

export async function fetchCategories() {
  const { data, error } = await supabase
    .from("property_categories")
    .select("id, name, slug, icon")
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw error;
  return data ?? [];
}

export async function fetchHomeStats() {
  const [props, cats] = await Promise.all([
    supabase.from("properties").select("id", { count: "exact", head: true }).eq("status", "active"),
    supabase.from("property_categories").select("id", { count: "exact", head: true }).eq("is_active", true),
  ]);
  return { listings: props.count ?? 0, categories: cats.count ?? 0 };
}

export function formatRent(rent: number | null) {
  if (rent == null || rent <= 0) return "Contact for pricing";
  return `$${Math.round(rent).toLocaleString("en-US")}/mo`;
}
