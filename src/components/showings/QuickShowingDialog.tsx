import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { SelectItem } from "@/components/ui/select";
import { DateTimeFields, ShowingSelect } from "./ShowingControls";
import {
  schedulableClientsQuery,
  showingPropertiesQuery,
  clientShowingsQuery,
} from "@/lib/showings-query";
import { createShowingForClient } from "@/lib/showings.functions";
import {
  clientShowingsFilters,
  STATUS_LABELS,
  showingStatus,
  scheduleInput,
  type ShowingStatus,
} from "@/lib/showings";
export function QuickShowingDialog({
  open,
  onClose,
  client,
}: {
  open: boolean;
  onClose: () => void;
  client?: { id: string; name: string | null };
}) {
  const [userId, setUserId] = useState(client?.id ?? "");
  const [propertyId, setPropertyId] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [status, setStatus] = useState<ShowingStatus>("pending");
  const [saving, setSaving] = useState(false);
  const clients = useQuery({ ...schedulableClientsQuery, enabled: open && !client });
  const properties = useQuery({ ...showingPropertiesQuery, enabled: open });
  const details = useQuery({
    ...clientShowingsQuery(userId, clientShowingsFilters.parse({})),
    enabled: open && Boolean(userId),
  });
  const create = useServerFn(createShowingForClient);
  const qc = useQueryClient();
  async function save() {
    const v = scheduleInput.safeParse({ date, time });
    if (!v.success || !userId || !propertyId) {
      toast.error(
        v.success
          ? "Please select a client and property."
          : (v.error.issues[0]?.message ?? "Please check the date and time."),
      );
      return;
    }
    setSaving(true);
    try {
      await create({ data: { userId, propertyId, ...v.data, status } });
      const name = client?.name ?? clients.data?.find((c) => c.id === userId)?.name ?? "client";
      toast.success(`Showing created successfully for ${name}.`);
      onClose();
      await qc.invalidateQueries({ queryKey: ["showings"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't create showing.");
    } finally {
      setSaving(false);
    }
  }
  const loadError = clients.error || properties.error || details.error;
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v && !saving) onClose();
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{client ? "New showing for this client" : "New showing"}</DialogTitle>
          <DialogDescription>{client?.name ?? "Schedule a visit for a client."}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {!client && (
            <ShowingSelect
              label="Client"
              value={userId}
              onChange={(v) => {
                setUserId(v);
                setDate("");
              }}
              disabled={saving || clients.isPending}
            >
              {clients.data?.map((c) => (
                <SelectItem key={c.id} value={c.id} className="whitespace-normal">
                  {c.name ?? c.email ?? "Client"} — {c.email}
                </SelectItem>
              ))}
            </ShowingSelect>
          )}
          {!client && clients.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">No schedulable clients available.</p>
          )}
          <ShowingSelect
            label="Property"
            value={propertyId}
            onChange={setPropertyId}
            disabled={saving || properties.isPending}
          >
            {properties.data?.map((p) => (
              <SelectItem key={p.id} value={p.id} className="whitespace-normal">
                {p.address} — {p.unit_type}, {p.city}
              </SelectItem>
            ))}
          </ShowingSelect>
          {properties.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">No active properties available.</p>
          )}
          <DateTimeFields
            date={date}
            time={time}
            onDate={setDate}
            onTime={setTime}
            fullDates={details.data?.fullDates ?? []}
            disabled={saving || !userId || details.isPending || Boolean(details.error)}
          />
          <ShowingSelect
            label="Status"
            value={status}
            onChange={(v) => {
              const s = showingStatus.safeParse(v);
              if (s.success) setStatus(s.data);
            }}
            disabled={saving}
          >
            {Object.entries(STATUS_LABELS).map(([v, label]) => (
              <SelectItem key={v} value={v}>
                {label}
              </SelectItem>
            ))}
          </ShowingSelect>
          {loadError && (
            <p role="alert" className="text-sm text-destructive">
              Couldn't load scheduling options.{" "}
              <Button
                type="button"
                variant="link"
                onClick={() => {
                  void clients.refetch();
                  void properties.refetch();
                  if (userId) void details.refetch();
                }}
              >
                Try again
              </Button>
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                saving ||
                !userId ||
                !propertyId ||
                !date ||
                !time ||
                details.isPending ||
                Boolean(loadError)
              }
            >
              {saving ? "Creating…" : "Create showing"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
