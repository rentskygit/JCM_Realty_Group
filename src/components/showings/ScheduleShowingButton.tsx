import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarDays } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { DateTimeFields } from "./ShowingControls";
import { getShowingEligibility, createMyShowing } from "@/lib/showings.functions";
import { formatShowing, scheduleInput } from "@/lib/showings";
import { formatMoney } from "@/lib/apartment-detail";
export function ScheduleShowingButton({
  property,
}: {
  property: {
    id: string;
    slug: string;
    address: string;
    unit_type: string;
    city: string | null;
    state: string | null;
    rent: number | null;
  };
}) {
  const { user, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [saving, setSaving] = useState(false);
  const qc = useQueryClient();
  const eligibility = useServerFn(getShowingEligibility);
  const create = useServerFn(createMyShowing);
  const check = useQuery({
    queryKey: ["showings", "eligibility", user?.id, property.id],
    queryFn: () => eligibility({ data: { propertyId: property.id } }),
    enabled: open && Boolean(user),
    staleTime: 0,
  });
  async function save() {
    const parsed = scheduleInput.safeParse({ date, time });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Please select a date and time.");
      return;
    }
    setSaving(true);
    try {
      await create({ data: { propertyId: property.id, ...parsed.data } });
      toast.success(`Showing scheduled successfully for ${formatShowing(date, time)}.`);
      setOpen(false);
      setDate("");
      setTime("");
      await qc.invalidateQueries({ queryKey: ["showings"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't schedule showing.");
    } finally {
      setSaving(false);
    }
  }
  const returnTo = `/apartments/${property.slug}`;
  return (
    <>
      <Button
        size="xl"
        className="mt-6 w-full rounded-lg hover:bg-copper"
        disabled={loading}
        onClick={() => setOpen(true)}
      >
        <CalendarDays />
        Schedule a showing
      </Button>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!saving) setOpen(v);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          {!user ? (
            <>
              <DialogHeader>
                <DialogTitle>Sign in required</DialogTitle>
                <DialogDescription>
                  You need an account to schedule showings. Sign in or create one for free.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button asChild variant="outline">
                  <Link to="/register" search={{ returnTo }}>
                    Create account
                  </Link>
                </Button>
                <Button asChild>
                  <Link to="/login" search={{ returnTo }}>
                    Sign in
                  </Link>
                </Button>
              </DialogFooter>
            </>
          ) : check.isPending ? (
            <>
              <DialogHeader>
                <DialogTitle>Schedule a showing</DialogTitle>
                <DialogDescription>Checking your qualification…</DialogDescription>
              </DialogHeader>
            </>
          ) : check.error ? (
            <>
              <DialogHeader>
                <DialogTitle>Schedule a showing</DialogTitle>
                <DialogDescription>Couldn't check your eligibility.</DialogDescription>
              </DialogHeader>
              <Button onClick={() => void check.refetch()}>Try again</Button>
            </>
          ) : !check.data?.hasQualification ? (
            <>
              <DialogHeader>
                <DialogTitle>Qualification required</DialogTitle>
                <DialogDescription>Complete your qualification first</DialogDescription>
              </DialogHeader>
              <p className="text-sm text-muted-foreground">
                To schedule a showing, you must first complete your rental qualification. It only
                takes a few minutes.
              </p>
              <DialogFooter>
                <Button asChild>
                  <Link to="/qualifications">Go to qualification</Link>
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Schedule a showing</DialogTitle>
                <DialogDescription>
                  {property.address} — {property.unit_type}
                </DialogDescription>
              </DialogHeader>
              <div className="border-b border-border pb-4">
                <p className="text-sm text-muted-foreground">
                  {[property.city, property.state].filter(Boolean).join(", ")}
                </p>
                <p className="mt-1 font-semibold">
                  {property.rent ? `${formatMoney(property.rent)} /month` : "Contact for pricing"}
                </p>
              </div>
              <form
                className="space-y-6"
                onSubmit={(e) => {
                  e.preventDefault();
                  void save();
                }}
              >
                <DateTimeFields
                  date={date}
                  time={time}
                  onDate={setDate}
                  onTime={setTime}
                  fullDates={check.data.fullDates}
                  disabled={saving}
                />
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving || !date || !time}>
                    {saving ? "Scheduling…" : "Schedule"}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
