import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarDays, House } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { myShowingsQuery } from "@/lib/showings-query";
import { rescheduleMyShowing, deleteMyShowing } from "@/lib/showings.functions";
import {
  canReschedule,
  formatShowing,
  scheduleInput,
  MY_SHOWINGS_PAGE_SIZE,
  type Showing,
} from "@/lib/showings";
import { sortImages } from "@/lib/apartment-detail";
import { resolveImageUrl } from "@/lib/properties";
import {
  ShowingBadge,
  ShowingPagination,
  RescheduleDialog,
  DeleteShowingDialog,
} from "./ShowingControls";
export function MyShowingsPage({ page }: { page: number }) {
  const { data } = useSuspenseQuery(myShowingsQuery(page));
  const navigate = useNavigate();
  const qc = useQueryClient();
  const reschedule = useServerFn(rescheduleMyShowing);
  const remove = useServerFn(deleteMyShowing);
  const [selected, setSelected] = useState<Showing | null>(null);
  const [deleting, setDeleting] = useState<Showing | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [saving, setSaving] = useState(false);
  async function save() {
    if (!selected) return;
    const parsed = scheduleInput.safeParse({ date, time });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Please check the date and time.");
      return;
    }
    setSaving(true);
    try {
      await reschedule({ data: { id: selected.id, ...parsed.data } });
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
      if (data.rows.length === 1 && page > 1)
        await navigate({ to: "/showings", search: { page: page - 1 } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't delete showing.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <h1 className="mb-8 text-3xl">My Showings</h1>
        <div className="space-y-4">
          {data.rows.map((s) => {
            const image = resolveImageUrl(
              sortImages(s.property?.property_images ?? [])[0]?.image_path,
            );
            return (
              <article
                key={s.id}
                className="flex flex-col overflow-hidden rounded-lg border border-border bg-card sm:flex-row"
              >
                <div className="flex aspect-[16/9] w-full shrink-0 items-center justify-center bg-muted sm:aspect-auto sm:w-44">
                  {image ? (
                    <img
                      src={image}
                      alt={s.property?.address ?? "Apartment"}
                      className="h-full w-full object-cover sm:aspect-[4/3]"
                    />
                  ) : (
                    <House className="size-10 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0 flex-1 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      {s.property ? (
                        <Link
                          to="/apartments/$slug"
                          params={{ slug: s.property.slug }}
                          className="break-words text-lg font-semibold hover:underline"
                        >
                          {s.property.address} — {s.property.unit_type}
                        </Link>
                      ) : (
                        <h2>Apartment unavailable</h2>
                      )}
                      <p className="mt-1 text-sm text-muted-foreground">
                        {[s.property?.city, s.property?.state].filter(Boolean).join(", ")}
                      </p>
                    </div>
                    <ShowingBadge status={s.status} />
                  </div>
                  <p className="mt-4 flex items-center gap-2 text-sm">
                    <CalendarDays className="size-4 shrink-0" />
                    {formatShowing(s.showing_date, s.showing_time)}
                  </p>
                  <div className="mt-4 flex gap-2">
                    {canReschedule(s.status) && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelected(s);
                          setDate(s.showing_date);
                          setTime(s.showing_time);
                        }}
                      >
                        Reschedule
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      onClick={() => setDeleting(s)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        {!data.rows.length && (
          <div className="border-y border-border py-16 text-center">
            <CalendarDays className="mx-auto mb-4 size-10 text-muted-foreground" />
            <p className="text-muted-foreground">You don't have any showings yet.</p>
            <Button asChild className="mt-6">
              <Link to="/apartments">Browse apartments</Link>
            </Button>
          </div>
        )}
        <ShowingPagination
          page={page}
          total={data.total}
          size={MY_SHOWINGS_PAGE_SIZE}
          onPage={(v) => void navigate({ to: "/showings", search: { page: v } })}
        />
      </main>
      <SiteFooter />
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
