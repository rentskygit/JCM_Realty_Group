import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Send, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ReviewBadge } from "@/components/admin/OwnerReviewsPage";
import { listActiveProperties } from "@/lib/clients.functions";
import {
  listClientPropertyApplications,
  sendPropertyApplication,
  withdrawPropertyApplication,
} from "@/lib/owner-reviews.functions";

const when = (v: string | null) =>
  v
    ? new Date(v).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";

// Equipo de JCM: enviar la aplicación del cliente al dueño de una propiedad y seguir su decisión.
export function OwnerReviewPanel({
  clientId,
  hasApplication,
  defaultPropertyId,
}: {
  clientId: string;
  hasApplication: boolean;
  defaultPropertyId: string | null;
}) {
  const qc = useQueryClient();
  const load = useServerFn(listClientPropertyApplications);
  const withdraw = useServerFn(withdrawPropertyApplication);
  const key = ["owner-reviews", "client", clientId];
  const reviews = useQuery({ queryKey: key, queryFn: () => load({ data: { clientId } }) });
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  async function undo(id: string) {
    setBusy(id);
    try {
      await withdraw({ data: { id } });
      toast.success("Application withdrawn");
      await qc.invalidateQueries({ queryKey: ["owner-reviews"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't withdraw the application.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Owner review</h3>
          <p className="text-sm text-muted-foreground">
            Send this client&apos;s application to the owner of a property. The owner sees the full
            application and documents, and approves or rejects it.
          </p>
        </div>
        <Button disabled={!hasApplication} onClick={() => setSending(true)}>
          <Send /> Send to owner
        </Button>
      </div>
      {!hasApplication && (
        <p className="text-sm text-muted-foreground">
          The client needs an application before it can be sent.
        </p>
      )}
      {reviews.isPending ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : reviews.error ? (
        <p role="alert" className="text-sm text-destructive">
          {reviews.error instanceof Error
            ? reviews.error.message
            : "Couldn't load the owner reviews."}
        </p>
      ) : !reviews.data?.length ? (
        <p className="text-sm text-muted-foreground">Not sent to any owner yet.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {reviews.data.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start gap-3 p-4">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-medium">{r.property}</p>
                <p className="text-xs text-muted-foreground">
                  {r.companyName ?? "Owner"} · Sent {when(r.sentAt)} by {r.sentBy}
                </p>
                {r.jcmNote && <p className="text-sm">JCM note: {r.jcmNote}</p>}
                {r.decidedAt && (
                  <p className="text-sm">
                    {r.status === "approved" ? "Approved" : "Rejected"} by {r.decidedBy ?? "Owner"}{" "}
                    · {when(r.decidedAt)}
                    {r.ownerNote ? ` — ${r.ownerNote}` : ""}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <ReviewBadge status={r.status} />
                {r.status === "sent" && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy === r.id}
                    onClick={() => void undo(r.id)}
                  >
                    <Undo2 /> Withdraw
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {sending && (
        <SendDialog
          clientId={clientId}
          defaultPropertyId={defaultPropertyId}
          onClose={() => setSending(false)}
        />
      )}
    </section>
  );
}

function SendDialog({
  clientId,
  defaultPropertyId,
  onClose,
}: {
  clientId: string;
  defaultPropertyId: string | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const loadProps = useServerFn(listActiveProperties);
  const send = useServerFn(sendPropertyApplication);
  const properties = useQuery({
    queryKey: ["clients", "active-properties"],
    queryFn: () => loadProps(),
  });
  const [propertyId, setPropertyId] = useState(defaultPropertyId ?? "");
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const error = !propertyId
    ? "Select the property."
    : note.length > 2000
      ? "The note can have at most 2000 characters."
      : null;

  async function submit() {
    setTried(true);
    if (error) return;
    setSaving(true);
    try {
      await send({ data: { clientId, propertyId, note } });
      toast.success("Application sent to the owner");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["owner-reviews"] }),
        qc.invalidateQueries({ queryKey: ["clients"] }),
      ]);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't send the application.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-lg">
        <DialogHeader>
          <DialogTitle>Send application to the owner</DialogTitle>
          <DialogDescription>
            The owner of the property will see the full application and documents and decide.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="send-property">Property</Label>
            <Select value={propertyId} onValueChange={setPropertyId}>
              <SelectTrigger
                id="send-property"
                className="h-11"
                aria-invalid={Boolean(tried && !propertyId)}
              >
                <SelectValue
                  placeholder={properties.isPending ? "Loading properties…" : "Select a property"}
                />
              </SelectTrigger>
              <SelectContent>
                {(properties.data ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.address} — {p.unit_type}
                    {p.city ? `, ${p.city}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="send-note">Note for the owner (optional)</Label>
            <Textarea
              id="send-note"
              rows={4}
              maxLength={2000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          {tried && error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={saving} onClick={() => void submit()}>
            <Send /> {saving ? "Sending…" : "Send"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
