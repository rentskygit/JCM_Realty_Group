import { useEffect, useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { formatRent, type ApartmentCard } from "@/lib/properties";

// Leaflet + OpenStreetMap desde CDN (gratis, sin API key), como el mapa de la web anterior.
const LEAFLET = "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist";
const BOSTON: [number, number] = [42.3601, -71.0589];

type LatLng = [number, number];
type LMarker = { addTo(map: LMap): LMarker; bindPopup(el: HTMLElement): LMarker; remove(): void };
type LMap = {
  setView(center: LatLng, zoom: number): LMap;
  fitBounds(bounds: LatLng[], options: { padding: [number, number]; maxZoom: number }): void;
  remove(): void;
  invalidateSize(): void;
};
type Leaflet = {
  map(el: HTMLElement, options: { scrollWheelZoom: boolean }): LMap;
  tileLayer(
    url: string,
    options: { attribution: string; maxZoom: number },
  ): { addTo(map: LMap): void };
  marker(pos: LatLng, options: { icon: unknown; title: string }): LMarker;
  divIcon(options: { className: string; html: string; iconSize: null }): unknown;
};

let loader: Promise<Leaflet> | null = null;
function loadLeaflet() {
  const w = window as unknown as { L?: Leaflet };
  if (w.L) return Promise.resolve(w.L);
  loader ??= new Promise<Leaflet>((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = `${LEAFLET}/leaflet.css`;
    document.head.appendChild(css);
    const script = document.createElement("script");
    script.src = `${LEAFLET}/leaflet.js`;
    script.async = true;
    script.onload = () => (w.L ? resolve(w.L) : reject(new Error("Leaflet missing")));
    script.onerror = () => {
      loader = null;
      reject(new Error("Couldn't load the map"));
    };
    document.head.appendChild(script);
  });
  return loader;
}

const escape = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function ApartmentsMap({ apartments }: { apartments: ApartmentCard[] }) {
  const router = useRouter();
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<{ L: Leaflet; map: LMap; markers: LMarker[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const located = apartments.filter((a) => a.latitude !== null && a.longitude !== null);

  useEffect(() => {
    let cancelled = false;
    loadLeaflet()
      .then((L) => {
        if (cancelled || !el.current || map.current) return;
        const m = L.map(el.current, { scrollWheelZoom: false }).setView(BOSTON, 11);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 19,
        }).addTo(m);
        map.current = { L, map: m, markers: [] };
        setFailed(false);
        draw();
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      map.current?.map.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => draw());

  function draw() {
    const current = map.current;
    if (!current) return;
    current.markers.forEach((mk) => mk.remove());
    current.markers = located.map((a) => {
      const pos: LatLng = [a.latitude as number, a.longitude as number];
      const icon = current.L.divIcon({
        className: "jcm-map-pin",
        html: `<span>${escape(a.rent ? formatRent(a.rent).replace("/mo", "") : "View")}</span>`,
        iconSize: null,
      });
      // Popup armado con nodos DOM (sin HTML del usuario).
      const popup = document.createElement("div");
      popup.className = "jcm-map-popup";
      if (a.image_url) {
        const img = document.createElement("img");
        img.src = a.image_url;
        img.alt = a.address;
        popup.appendChild(img);
      }
      const title = document.createElement("strong");
      title.textContent = `${a.address} · ${a.unit_type}`;
      const meta = document.createElement("span");
      meta.textContent = [[a.city, a.state].filter(Boolean).join(", "), formatRent(a.rent)]
        .filter(Boolean)
        .join(" — ");
      const link = document.createElement("a");
      link.href = `/apartments/${encodeURIComponent(a.slug)}`;
      link.textContent = "View apartment →";
      link.addEventListener("click", (e) => {
        e.preventDefault();
        void router.navigate({ to: "/apartments/$slug", params: { slug: a.slug } });
      });
      popup.append(title, meta, link);
      return current.L.marker(pos, { icon, title: a.address }).bindPopup(popup).addTo(current.map);
    });
    if (located.length === 1)
      current.map.setView([located[0]!.latitude as number, located[0]!.longitude as number], 14);
    else if (located.length > 1)
      current.map.fitBounds(
        located.map((a) => [a.latitude as number, a.longitude as number]),
        { padding: [40, 40], maxZoom: 15 },
      );
    current.map.invalidateSize();
  }

  return (
    <div className="relative">
      <div
        ref={el}
        className="h-[480px] w-full overflow-hidden rounded-lg border border-border bg-surface"
        aria-label="Apartments map"
        role="region"
      />
      {failed && (
        <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
          The map couldn't load. Please try again later.
        </p>
      )}
      {!failed && apartments.length > 0 && located.length < apartments.length && (
        <p className="mt-2 text-xs text-muted-foreground">
          {apartments.length - located.length} of {apartments.length} apartments don't have a map
          location yet.
        </p>
      )}
    </div>
  );
}
