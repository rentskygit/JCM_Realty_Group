import { useState } from "react";
import { DateInput } from "@/components/ui/date-input";
import { Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { SelectItem } from "@/components/ui/select";
import { clientShowingsQuery, showingPropertiesQuery } from "@/lib/showings-query";
import { updateShowingStatus, rescheduleShowing, deleteShowing } from "@/lib/showings.functions";
import {
  STATUS_LABELS,
  STATUS_STYLES,
  showingStatus,
  clientShowingsFilters,
  showingClientsFilters,
  formatShowing,
  scheduleInput,
  type ClientShowingsFilters,
  type Showing,
} from "@/lib/showings";
import { ShowingSelect, RescheduleDialog, DeleteShowingDialog } from "./ShowingControls";
import { QuickShowingDialog } from "./QuickShowingDialog";
import { AdviserSelect } from "./AdviserSelect";
import { useAuth } from "@/hooks/useAuth";
export function ClientShowingsPage({
  userId,
  filters,
}: {
  userId: string;
  filters: ClientShowingsFilters;
}) {
  const { data } = useSuspenseQuery(clientShowingsQuery(userId, filters));
  const { data: properties } = useSuspenseQuery(showingPropertiesQuery);
  const [draft, setDraft] = useState(filters);
  const [newShowing, setNewShowing] = useState(false);
  const [selected, setSelected] = useState<Showing | null>(null);
  const [deleting, setDeleting] = useState<Showing | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusSaving, setStatusSaving] = useState<string | null>(null);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const setStatus = useServerFn(updateShowingStatus);
  const reschedule = useServerFn(rescheduleShowing);
  const remove = useServerFn(deleteShowing);
  async function status(id: string, value: string) {
    const s = showingStatus.safeParse(value);
    if (!s.success) return;
    setStatusSaving(id);
    try {
      await setStatus({ data: { id, status: s.data } });
      toast.success("Showing status updated.");
      await qc.invalidateQueries({ queryKey: ["showings"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't update status.");
    } finally {
      setStatusSaving(null);
    }
  }
  async function save() {
    if (!selected) return;
    const p = scheduleInput.safeParse({ date, time });
    if (!p.success) {
      toast.error(p.error.issues[0]?.message ?? "Please check the date and time.");
      return;
    }
    setSaving(true);
    try {
      await reschedule({ data: { id: selected.id, ...p.data } });
      toast.success(`Showing rescheduled successfully for ${formatShowing(date, time)}.`);
      setSelected(null);
      await qc.invalidateQueries({ queryKey: ["showings"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't reschedule showing.");
    } finally {
      setSaving(false);
    }
  }
  async function del() {
    if (!deleting) return;
    setSaving(true);
    try {
      await remove({ data: { id: deleting.id } });
      toast.success("Showing deleted successfully.");
      setDeleting(null);
      await qc.invalidateQueries({ queryKey: ["showings"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't delete showing.");
    } finally {
      setSaving(false);
    }
  }
  const propertyChoices = [...properties];
  for (const s of data.rows) {
    if (s.property && !propertyChoices.some((p) => p.id === s.property?.id))
      propertyChoices.push(s.property);
  }
  return (
    <div>
      <Button asChild variant="link" className="mb-5 p-0">
        <Link to="/admin/showings" search={showingClientsFilters.parse({})}>
          <ArrowLeft />
          Back
        </Link>
      </Button>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words text-3xl">{data.client.name ?? "Client"}</h1>
          <p className="mt-2 break-all text-muted-foreground">{data.client.email}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>Adviser:</span>
            <AdviserSelect
              clientId={data.client.id}
              clientName={data.client.name}
              adviserId={data.client.assigned_adviser_id}
              adviserName={data.client.adviser_name}
              onSaved={async (agentId) => {
                if (!data.all && agentId !== user?.id) {
                  toast.info("This client is no longer assigned to you.");
                  await navigate({
                    to: "/admin/showings",
                    search: showingClientsFilters.parse({}),
                  });
                  await qc.invalidateQueries({ queryKey: ["showings", "clients"] });
                  return;
                }
                await qc.invalidateQueries({ queryKey: ["showings"] });
              }}
            />
          </div>
        </div>
        <Button onClick={() => setNewShowing(true)}>
          <Plus />
          New showing for this client
        </Button>
      </div>
      <form
        className="mb-8 space-y-5 border-y border-border py-6"
        onSubmit={(e) => {
          e.preventDefault();
          const p = clientShowingsFilters.safeParse(draft);
          if (!p.success) {
            toast.error(p.error.issues[0]?.message ?? "Please check the filters.");
            return;
          }
          void navigate({ to: "/admin/showings/$userId", params: { userId }, search: p.data });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <ShowingSelect
            label="Status"
            value={draft.status}
            onChange={(v) => {
              if (v === "all") setDraft({ ...draft, status: "all" });
              else {
                const s = showingStatus.safeParse(v);
                if (s.success) setDraft({ ...draft, status: s.data });
              }
            }}
          >
            <SelectItem value="all">All</SelectItem>
            {Object.entries(STATUS_LABELS).map(([v, label]) => (
              <SelectItem key={v} value={v}>
                {label}
              </SelectItem>
            ))}
          </ShowingSelect>
          {(["dateFrom", "dateTo"] as const).map((key, i) => (
            <div key={key} className="space-y-2">
              <Label htmlFor={key}>{i === 0 ? "From" : "To"}</Label>
              <DateInput
                clearable
                className="h-11"
                id={key}
                value={draft[key]}
                onChange={(value) => setDraft({ ...draft, [key]: value })}
              />
            </div>
          ))}
          <ShowingSelect
            label="Property"
            value={draft.propertyId}
            onChange={(v) => setDraft({ ...draft, propertyId: v })}
          >
            <SelectItem value="all">All</SelectItem>
            {propertyChoices.map((p) => (
              <SelectItem key={p.id} value={p.id} className="whitespace-normal">
                {p.address} — {p.unit_type}
              </SelectItem>
            ))}
          </ShowingSelect>
          <ShowingSelect
            label="Sort"
            value={draft.sort}
            onChange={(v) => {
              if (v === "asc" || v === "desc") setDraft({ ...draft, sort: v });
            }}
          >
            <SelectItem value="desc">Newest first</SelectItem>
            <SelectItem value="asc">Oldest first</SelectItem>
          </ShowingSelect>
        </div>
        <Button type="submit">
          <Search />
          Filter
        </Button>
      </form>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted">
            <tr>
              {["Date & time", "Property", "Status", "Created", "Actions"].map((t) => (
                <th key={t} className="whitespace-nowrap p-4 font-medium">
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((s) => {
              const parsed = showingStatus.safeParse(s.status);
              const value = parsed.success ? parsed.data : "pending";
              return (
                <tr key={s.id} className="border-b border-border last:border-0">
                  <td className="whitespace-nowrap p-4">
                    {formatShowing(s.showing_date, s.showing_time)}
                  </td>
                  <td className="min-w-44 p-4">
                    {s.property ? (
                      <Link
                        to="/apartments/$slug"
                        params={{ slug: s.property.slug }}
                        className="hover:underline"
                      >
                        {s.property.address} — {s.property.unit_type}
                      </Link>
                    ) : (
                      "Apartment unavailable"
                    )}
                  </td>
                  <td className="min-w-40 p-4">
                    <ShowingSelect
                      label="Status"
                      hideLabel
                      value={value}
                      onChange={(v) => void status(s.id, v)}
                      disabled={statusSaving !== null}
                    >
                      {Object.entries(STATUS_LABELS).map(([v, l]) => (
                        <SelectItem
                          key={v}
                          value={v}
                          className={STATUS_STYLES[v as keyof typeof STATUS_STYLES]}
                        >
                          {l}
                        </SelectItem>
                      ))}
                    </ShowingSelect>
                  </td>
                  <td className="whitespace-nowrap p-4">
                    {s.created_at
                      ? new Date(s.created_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })
                      : "—"}
                  </td>
                  <td className="p-4">
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelected(s);
                          setDate(s.showing_date);
                          setTime(s.showing_time);
                        }}
                      >
                        Reschedule
                      </Button>
                      {data.all && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => setDeleting(s)}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!data.rows.length && (
              <tr>
                <td colSpan={5} className="p-12 text-center text-muted-foreground">
                  No showings match the current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {newShowing && (
        <QuickShowingDialog open client={data.client} onClose={() => setNewShowing(false)} />
      )}
      <RescheduleDialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        date={date}
        time={time}
        onDate={setDate}
        onTime={setTime}
        fullDates={data.fullDates}
        currentDate={selected?.showing_date ?? ""}
        onSave={() => void save()}
        saving={saving}
      />
      <DeleteShowingDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onDelete={() => void del()}
        saving={saving}
      />
    </div>
  );
}
