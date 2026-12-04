import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { MapPin } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { geocodeMissingProperties } from "@/lib/property-geocode.functions";

// Ubica en el mapa las propiedades que no tienen coordenadas (las nuevas se ubican solas al guardar).
export function LocatePropertiesButton() {
  const locate = useServerFn(geocodeMissingProperties);
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      let located = 0;
      let failed = 0;
      let remaining = 0;
      // Hasta 5 tandas por clic (~40 propiedades) para no dejar la pantalla esperando demasiado.
      for (let round = 0; round < 5; round++) {
        const result = await locate();
        located += result.located;
        failed += result.failed;
        remaining = result.remaining;
        if (remaining === 0 || result.located === 0) break;
      }
      if (located === 0 && failed === 0) toast.success("All properties are already on the map.");
      else
        toast.success(
          `${located} located${failed ? `, ${failed} couldn't be found (check the address)` : ""}${remaining ? `, ${remaining} pending — click again` : ""}.`,
        );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't locate properties.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button
      variant="outline"
      disabled={busy}
      onClick={() => void run()}
      title="Find map coordinates for properties without a location"
    >
      <MapPin />
      {busy ? "Locating…" : "Locate on map"}
    </Button>
  );
}
