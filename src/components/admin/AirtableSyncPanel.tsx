import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getAirtableSyncStatus, syncAirtableNow } from "@/lib/airtable.functions";

const when = (v: string) =>
  new Date(v).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

// Estado de la sincronización con Airtable y botón "Sync now" (solo JCM / Super Admin).
export function AirtableSyncPanel() {
  const qc = useQueryClient();
  const load = useServerFn(getAirtableSyncStatus);
  const sync = useServerFn(syncAirtableNow);
  const status = useQuery({
    queryKey: ["airtable-sync"],
    queryFn: () => load(),
    refetchInterval: 60_000,
  });
  const [busy, setBusy] = useState(false);
  if (!status.data?.enabled) return null;
  const last = status.data.runs[0];

  async function run() {
    setBusy(true);
    try {
      const r = await sync();
      if (r.skipped) toast.info("A sync is already running. Try again in a minute.");
      else if (r.errors.length) toast.error(`Sync finished with errors: ${r.errors[0]}`);
      else
        toast.success(
          `Synced: ${r.imported} imported, ${r.updatedWeb} updated here, ${r.updatedAirtable + r.createdAirtable} sent to Airtable${r.pending ? `, ${r.pending} pending` : ""}.`,
        );
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["airtable-sync"] }),
        qc.invalidateQueries({ queryKey: ["admin-properties"] }),
        qc.invalidateQueries({ queryKey: ["airtable-statuses"] }),
      ]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't sync with Airtable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border px-4 py-3 text-sm">
      <span className="font-medium">Airtable</span>
      {!status.data.ready ? (
        <span className="text-destructive">{status.data.message}</span>
      ) : (
        <span className="text-muted-foreground">
          {last
            ? `Last sync ${when(last.started_at)}${last.ok === false ? " (with errors)" : ""}`
            : "Not synced yet"}{" "}
          · {status.data.linked} linked · {status.data.toEdit} to edit
        </span>
      )}
      <Button
        size="sm"
        variant="outline"
        disabled={busy || !status.data.ready}
        onClick={() => void run()}
      >
        <RefreshCw className={busy ? "animate-spin" : ""} /> {busy ? "Syncing…" : "Sync now"}
      </Button>
    </div>
  );
}
