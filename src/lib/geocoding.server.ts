// Geocodificación con Nominatim (OpenStreetMap), igual que el GeocodingService de Laravel.
// Gratis y sin API key; su política pide máximo 1 consulta por segundo y un User-Agent propio.
type Coords = { lat: number; lng: number };
export type AddressParts = {
  address: string;
  city: string | null;
  state: string | null;
  zip_code: string | null;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let lastCall = 0;

async function query(params: Record<string, string>): Promise<Coords | null> {
  const search = new URLSearchParams({ format: "json", limit: "1", countrycodes: "us", ...params });
  for (let attempt = 0; attempt < 2; attempt++) {
    const wait = 1100 - (Date.now() - lastCall);
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?${search}`, {
        headers: {
          "User-Agent": "JCMRealtyGroup/1.0 (agonzalez@jcmrealtygroup.com)",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(15_000),
      });
      if (response.status === 429) {
        await sleep(2000);
        continue;
      }
      if (!response.ok) return null;
      const data = (await response.json()) as { lat?: string; lon?: string }[];
      const lat = Number(data[0]?.lat);
      const lng = Number(data[0]?.lon);
      return Number.isFinite(lat) && Number.isFinite(lng) && data[0]?.lat ? { lat, lng } : null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function geocodeAddress(parts: AddressParts): Promise<Coords | null> {
  const { address, city, state, zip_code } = parts;
  if (!address && !city) return null;
  const structured: Record<string, string> = { street: address, country: "United States" };
  if (city) structured["city"] = city;
  if (state) structured["state"] = state;
  if (zip_code) structured["postalcode"] = zip_code;
  return (
    (await query(structured)) ??
    (await query({ q: [address, city, state, zip_code, "USA"].filter(Boolean).join(", ") })) ??
    (city && state ? await query({ city, state, country: "United States" }) : null)
  );
}

// Guarda las coordenadas de una propiedad (no falla si Nominatim no responde).
export async function geocodeProperty(id: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("properties")
    .select("address,city,state,zip_code")
    .eq("id", id)
    .maybeSingle();
  if (!data) return false;
  const coords = await geocodeAddress(data);
  if (!coords) return false;
  const { error } = await supabaseAdmin
    .from("properties")
    .update({ latitude: coords.lat, longitude: coords.lng })
    .eq("id", id);
  return !error;
}
