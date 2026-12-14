import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getAirtableSyncStatus } from "@/lib/airtable.functions";
import { syncLeadsNow } from "@/lib/client-account.functions";

// Sincronizar clientes ↔ Leads de Airtable (solo JCM / Super Admin).
export function LeadsSyncPanel() {
  const qc = useQueryClient();
  const load = useServerFn(getAirtableSyncStatus);
  const sync = useServerFn(syncLeadsNow);
  const status = useQuery({
    queryKey: ["airtable-sync"],
    queryFn: () => load(),
    refetchInterval: 60_000,
  });
  const [busy, setBusy] = useState(false);
  if (!status.data?.enabled) return null;

  async function run() {
    setBusy(true);
    try {
      const r = await sync();
      if (r.skipped) toast.info("A leads sync is already running. Try again in a minute.");
      else if (r.errors.length) toast.error(`Leads sync finished with errors: ${r.errors[0]}`);
      else
        toast.success(
          `Leads synced: ${r.createdUsers} accounts created, ${r.linkedUsers} linked,${r.repairedLinks ? ` ${r.repairedLinks} links repaired,` : ""} ${r.updatedWeb} updated here, ${r.updatedAirtable + r.createdLeads} sent to Airtable${r.importPending ? " · more to import on the next sync" : ""}${r.fullCheck ? ` · full check: ${r.fullCheck.remaining} left` : ""}.`,
        );
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["airtable-sync"] }),
        qc.invalidateQueries({ queryKey: ["clients"] }),
      ]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't sync leads.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-border px-4 py-3 text-sm">
      <span className="font-medium">Airtable Leads</span>
      <span className="text-muted-foreground">
        Clients are synced with Airtable every 5 minutes.
      </span>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void run()}>
        <RefreshCw className={busy ? "animate-spin" : ""} /> {busy ? "Syncing…" : "Sync leads now"}
      </Button>
    </div>
  );
}
