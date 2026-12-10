import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Home, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getClientStatus, listRentableProperties, setClientStatus } from "@/lib/clients.functions";
import {
  CLIENT_STATUSES,
  CLIENT_STATUS_LABELS,
  CLIENT_STATUS_STYLES,
  type ClientStatus,
} from "@/lib/clients";
import { cn } from "@/lib/utils";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

// Estado del cliente en el proceso de renta, con su historial.
// Al marcarlo como "Rented" se elige la propiedad y, tras confirmar, la propiedad
// pasa a "Rented" y deja de aparecer en Apartments.
export function ClientStatusPanel({
  clientId,
  clientName,
}: {
  clientId: string;
  clientName: string;
}) {
  const qc = useQueryClient();
  const getStatus = useServerFn(getClientStatus);
  const listProperties = useServerFn(listRentableProperties);
  const save = useServerFn(setClientStatus);
  const key = ["clients", "status", clientId];
  const status = useQuery({ queryKey: key, queryFn: () => getStatus({ data: { id: clientId } }) });
  const [next, setNext] = useState<ClientStatus | null>(null);
  const [propertyId, setPropertyId] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const wantsRented = next === "rented";
  const properties = useQuery({
    queryKey: ["clients", "rentable-properties"],
    queryFn: () => listProperties(),
    enabled: wantsRented,
  });

  if (status.isPending)
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <Loader2 className="size-4 animate-spin" /> Loading status…
      </p>
    );
  if (status.error || !status.data)
    return (
      <p role="alert" className="text-sm text-destructive">
        {status.error instanceof Error ? status.error.message : "Couldn't load the status."}
      </p>
    );

  const current = status.data.status;
  const chosen = next ?? current;
  const changed =
    chosen !== current || (wantsRented && propertyId !== (status.data.rented?.id ?? ""));
  const selectedProperty = properties.data?.find((p) => p.id === propertyId);
  const releasing = current === "rented" && status.data.rented && changed;
  // Solo se ofrecen las propiedades disponibles y la que ya rentó este cliente.
  const options = (properties.data ?? []).filter(
    (p) => p.status === "active" || p.id === status.data.rented?.id,
  );

  async function apply() {
    setBusy(true);
    try {
      await save({
        data: { clientId, status: chosen, propertyId: wantsRented ? propertyId || null : null },
      });
      toast.success(
        wantsRented
          ? `${clientName} is now Rented. The property was marked as rented.`
          : `Status changed to ${CLIENT_STATUS_LABELS[chosen]}.`,
      );
      setNext(null);
      setPropertyId("");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["clients"] }),
        qc.invalidateQueries({ queryKey: ["admin"] }),
      ]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't change the status.");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <div className="rounded-lg border border-border bg-card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h3 className="font-semibold">Client status</h3>
          <Badge variant="outline" className={cn("ml-auto text-sm", CLIENT_STATUS_STYLES[current])}>
            {CLIENT_STATUS_LABELS[current]}
          </Badge>
        </div>
        {current === "rented" && status.data.rented && (
          <p className="mb-4 flex items-start gap-2 rounded-md border border-border bg-muted/40 p-3 text-sm">
            <Home className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              Rented <strong>{status.data.rented.address}</strong> — {status.data.rented.unit_type}
              {status.data.rented.city ? `, ${status.data.rented.city}` : ""}
            </span>
          </p>
        )}
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!changed) return;
            if (wantsRented && !propertyId) {
              toast.error("Select the property that was rented.");
              return;
            }
            setConfirming(true);
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="client-status-select">Change status</Label>
            <Select
              value={chosen}
              onValueChange={(v) => {
                const value = v as ClientStatus;
                setNext(value);
                setPropertyId(value === "rented" ? (status.data.rented?.id ?? "") : "");
              }}
            >
              <SelectTrigger id="client-status-select" className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CLIENT_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {CLIENT_STATUS_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {wantsRented && (
            <div className="space-y-2 rounded-lg border border-primary/40 bg-primary/5 p-4">
              <Label htmlFor="rented-property">Which property did the client rent?</Label>
              {properties.isPending ? (
                <p className="text-sm text-muted-foreground">Loading properties…</p>
              ) : !options.length ? (
                <p className="text-sm text-muted-foreground">There are no available properties.</p>
              ) : (
                <Select value={propertyId} onValueChange={setPropertyId}>
                  <SelectTrigger
                    id="rented-property"
                    className="h-11 min-w-0 bg-background text-left [&>span]:block [&>span]:min-w-0 [&>span]:truncate"
                  >
                    <SelectValue placeholder="Select a property" />
                  </SelectTrigger>
                  <SelectContent className="max-w-[min(36rem,calc(100vw-2rem))]">
                    {options.map((p) => (
                      <SelectItem key={p.id} value={p.id} className="whitespace-normal">
                        {p.address} — {p.unit_type}
                        {p.city ? `, ${p.city}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <p className="text-xs text-muted-foreground">
                The property will be marked as Rented and will no longer appear in Apartments.
              </p>
            </div>
          )}

          <Button type="submit" disabled={!changed || busy}>
            <Save /> Save status
          </Button>
        </form>
      </div>

      <div className="rounded-lg border border-border bg-card p-5 sm:p-6">
        <h3 className="mb-4 font-semibold">Status history</h3>
        {!status.data.events.length ? (
          <p className="text-sm text-muted-foreground">No status changes yet.</p>
        ) : (
          <ol className="relative space-y-4 border-l border-border pl-5">
            {status.data.events.map((e) => (
              <li key={e.id} className="relative">
                <span
                  className="absolute -left-[1.6rem] top-1.5 size-2.5 rounded-full bg-primary"
                  aria-hidden="true"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className={CLIENT_STATUS_STYLES[e.status]}>
                    {CLIENT_STATUS_LABELS[e.status]}
                  </Badge>
                  <time className="text-xs text-muted-foreground" dateTime={e.created_at}>
                    {when(e.created_at)}
                  </time>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  By {e.by}
                  {e.property ? ` · ${e.property}` : ""}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>

      <AlertDialog open={confirming} onOpenChange={(open) => !busy && setConfirming(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {wantsRented
                ? "Assign this rental?"
                : releasing
                  ? "Undo this rental?"
                  : `Change status to ${CLIENT_STATUS_LABELS[chosen]}?`}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                {wantsRented ? (
                  <p>
                    Are you sure <strong>{clientName}</strong> rented{" "}
                    <strong>
                      {selectedProperty
                        ? `${selectedProperty.address} — ${selectedProperty.unit_type}`
                        : "this property"}
                    </strong>
                    ? The property will change to <strong>Rented</strong> and clients won't see it
                    in Apartments anymore.
                  </p>
                ) : (
                  <p>
                    {clientName}'s status will change from {CLIENT_STATUS_LABELS[current]} to{" "}
                    {CLIENT_STATUS_LABELS[chosen]}.
                  </p>
                )}
                {releasing && status.data.rented && (
                  <p>
                    {clientName} is linked to the rental of{" "}
                    <strong>{status.data.rented.address}</strong>. Do you want to undo the rental
                    and unlink the client? The property will change to <strong>Active</strong> and
                    appear again in Apartments. The history is kept.
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void apply();
              }}
            >
              {busy
                ? "Saving…"
                : wantsRented
                  ? "Yes, assign rental"
                  : releasing
                    ? "Yes, undo rental"
                    : "Yes, change status"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
