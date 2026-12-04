import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getPropertyViewStats } from "@/lib/property-views.functions";
import { qualificationDate } from "@/components/qualifications/QualificationDetails";

// Número de visitas en la tabla de Properties; al hacer clic muestra las estadísticas.
export function PropertyViewsButton({
  propertyId,
  address,
  count,
}: {
  propertyId: string;
  address: string;
  count: number;
}) {
  const [open, setOpen] = useState(false);
  const load = useServerFn(getPropertyViewStats);
  const stats = useQuery({
    queryKey: ["property-views", propertyId],
    queryFn: () => load({ data: { propertyId } }),
    enabled: open,
  });
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="h-8 gap-1 px-2"
        onClick={() => setOpen(true)}
        aria-label={`View statistics for ${address}`}
        title="View statistics"
      >
        <BarChart3 className="size-4" />
        {count}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>View statistics</DialogTitle>
            <DialogDescription>{address}</DialogDescription>
          </DialogHeader>
          {stats.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {stats.error && (
            <p role="alert" className="text-sm text-destructive">
              Couldn't load view statistics.
            </p>
          )}
          {stats.data && (
            <div className="space-y-6">
              <dl className="grid grid-cols-3 gap-3 text-center">
                {[
                  { label: "Total views", value: stats.data.total },
                  { label: "Signed-in users", value: stats.data.unique_users },
                  { label: "Unique IPs", value: stats.data.unique_ips },
                ].map((s) => (
                  <div key={s.label} className="rounded-lg border border-border p-3">
                    <dd className="text-2xl font-bold">{s.value}</dd>
                    <dt className="text-xs text-muted-foreground">{s.label}</dt>
                  </div>
                ))}
              </dl>
              <p className="text-sm text-muted-foreground">
                Last viewed: {qualificationDate(stats.data.last_viewed_at)}
              </p>
              <div>
                <h3 className="mb-2 text-sm font-semibold">Views by user</h3>
                {stats.data.by_user.length ? (
                  <ul className="divide-y divide-border rounded-lg border border-border">
                    {stats.data.by_user.map((u) => (
                      <li key={u.user_id} className="flex items-center justify-between gap-3 p-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{u.name || "—"}</p>
                          <p className="truncate text-xs text-muted-foreground">{u.email || "—"}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold">{u.total}</p>
                          <p className="text-xs text-muted-foreground">
                            {qualificationDate(u.last_viewed_at, true)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No signed-in users have viewed this property yet.
                  </p>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
