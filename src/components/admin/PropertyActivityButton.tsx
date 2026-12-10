import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Activity, Home, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import { getPropertyActivity } from "@/lib/property-activity.functions";
import {
  CLIENT_STATUS_LABELS,
  CLIENT_STATUS_STYLES,
  CLIENT_STATUSES,
  defaultClientsFilters,
  type ClientStatus,
} from "@/lib/clients";

const asStatus = (s: string): ClientStatus =>
  (CLIENT_STATUSES as readonly string[]).includes(s) ? (s as ClientStatus) : "new";
const day = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

function ClientName({ id, name }: { id: string; name: string }) {
  const { hasModule } = useAuth();
  return hasModule("clients") ? (
    <Link
      to="/admin/clients"
      search={{ ...defaultClientsFilters, view: id }}
      className="font-medium underline-offset-2 hover:underline"
    >
      {name}
    </Link>
  ) : (
    <span className="font-medium">{name}</span>
  );
}

function StageBadge({ status }: { status: string }) {
  const s = asStatus(status);
  return (
    <Badge variant="outline" className={CLIENT_STATUS_STYLES[s]}>
      {CLIENT_STATUS_LABELS[s]}
    </Badge>
  );
}

// Botón "Activity" de cada propiedad: quién la rentó, showings agendados e interesados.
export function PropertyActivityButton({
  propertyId,
  address,
}: {
  propertyId: string;
  address: string;
}) {
  const [open, setOpen] = useState(false);
  const load = useServerFn(getPropertyActivity);
  const activity = useQuery({
    queryKey: ["admin", "property-activity", propertyId],
    queryFn: () => load({ data: { id: propertyId } }),
    enabled: open,
  });
  const a = activity.data;

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        title="Activity (showings, interested clients, rental)"
        aria-label={`Activity for ${address}`}
        onClick={() => setOpen(true)}
      >
        <Activity />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Property activity</DialogTitle>
            <DialogDescription>{address}</DialogDescription>
          </DialogHeader>
          {activity.isPending ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="size-4 animate-spin" /> Loading activity…
            </p>
          ) : activity.error || !a ? (
            <p role="alert" className="text-sm text-destructive">
              Couldn't load the activity of this property.
            </p>
          ) : (
            <div className="min-w-0 space-y-5">
              <div
                className={`flex items-start gap-3 rounded-lg border p-4 ${a.rentedBy ? "border-primary bg-primary/5" : "border-border"}`}
              >
                <Home className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                {a.rentedBy ? (
                  <p className="text-sm">
                    <strong>Rented</strong> by{" "}
                    <ClientName id={a.rentedBy.id} name={a.rentedBy.name} /> since{" "}
                    {day(a.rentedBy.since)}.
                  </p>
                ) : (
                  <p className="text-sm">
                    Not rented. Current status:{" "}
                    <strong>{a.property.status === "active" ? "Active" : a.property.status}</strong>
                    .
                  </p>
                )}
              </div>

              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["Showings", a.stats.showings],
                  ["Clients who scheduled", a.stats.showingClients],
                  ["Upcoming showings", a.stats.upcoming],
                  ["Interested clients", a.stats.interested],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg border border-border p-3">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="mt-1 text-2xl font-bold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>

              <Tabs defaultValue="showings">
                <TabsList className="h-auto flex-wrap">
                  <TabsTrigger value="showings">Showings ({a.showings.length})</TabsTrigger>
                  <TabsTrigger value="interested">Interested ({a.interested.length})</TabsTrigger>
                  <TabsTrigger value="history">Rental history ({a.history.length})</TabsTrigger>
                </TabsList>
                <TabsContent value="showings" className="mt-4">
                  {!a.showings.length ? (
                    <p className="text-sm text-muted-foreground">No showings scheduled yet.</p>
                  ) : (
                    <ul className="divide-y divide-border rounded-lg border border-border">
                      {a.showings.map((s) => (
                        <li key={s.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
                          <ClientName id={s.client.id} name={s.client.name} />
                          <span className="text-muted-foreground">
                            {day(s.date)} · {s.time}
                          </span>
                          <Badge variant="secondary" className="ml-auto capitalize">
                            {s.status}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </TabsContent>
                <TabsContent value="interested" className="mt-4">
                  {!a.interested.length ? (
                    <p className="text-sm text-muted-foreground">
                      No client has this as their property of interest.
                    </p>
                  ) : (
                    <ul className="divide-y divide-border rounded-lg border border-border">
                      {a.interested.map((c) => (
                        <li key={c.id} className="flex items-center gap-2 p-3 text-sm">
                          <ClientName id={c.id} name={c.name} />
                          <span className="ml-auto">
                            <StageBadge status={c.status} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </TabsContent>
                <TabsContent value="history" className="mt-4">
                  {!a.history.length ? (
                    <p className="text-sm text-muted-foreground">
                      This property hasn't been rented yet.
                    </p>
                  ) : (
                    <ul className="divide-y divide-border rounded-lg border border-border">
                      {a.history.map((h) => (
                        <li key={h.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
                          <ClientName id={h.client.id} name={h.client.name} />
                          <StageBadge status={h.status} />
                          <span className="ml-auto text-muted-foreground">{day(h.created_at)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </TabsContent>
              </Tabs>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
