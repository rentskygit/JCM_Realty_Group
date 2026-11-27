import { useState, useId, type ReactNode } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  SHOWING_TIMES,
  STATUS_LABELS,
  STATUS_STYLES,
  showingStatus,
  showingToday,
  formatShowing,
} from "@/lib/showings";
import { format } from "date-fns";
export function ShowingSelect({
  label,
  value,
  onChange,
  children,
  disabled = false,
  hideLabel = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
  disabled?: boolean;
  hideLabel?: boolean;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id} className="h-11 w-full">
          <SelectValue placeholder={`Select ${label.toLowerCase()}`} />
        </SelectTrigger>
        <SelectContent className="max-h-64 max-w-[calc(100vw-3rem)]">{children}</SelectContent>
      </Select>
    </div>
  );
}
export function DateTimeFields({
  date,
  time,
  onDate,
  onTime,
  fullDates,
  disabled = false,
  currentDate,
}: {
  date: string;
  time: string;
  onDate: (v: string) => void;
  onTime: (v: string) => void;
  fullDates: string[];
  disabled?: boolean;
  currentDate?: string;
}) {
  const [open, setOpen] = useState(false);
  const today = showingToday();
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="showing-date">Date</Label>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              id="showing-date"
              type="button"
              variant="outline"
              className="h-11 w-full justify-start font-normal"
              disabled={disabled}
            >
              <CalendarDays />
              {date ? formatShowing(date, "").replace(" · ", "") : "Select date"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              defaultMonth={date ? new Date(`${date}T12:00:00`) : new Date(`${today}T12:00:00`)}
              selected={date ? new Date(`${date}T12:00:00`) : undefined}
              disabled={(day) => {
                const d = format(day, "yyyy-MM-dd");
                return d < today || (fullDates.includes(d) && d !== currentDate);
              }}
              onSelect={(day) => {
                onDate(day ? format(day, "yyyy-MM-dd") : "");
                setOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
        <p className="text-xs text-muted-foreground">You can schedule up to 3 showings per day.</p>
      </div>
      <ShowingSelect label="Time" value={time} onChange={onTime} disabled={disabled}>
        {SHOWING_TIMES.map((t) => (
          <SelectItem key={t} value={t}>
            {t}
          </SelectItem>
        ))}
      </ShowingSelect>
    </div>
  );
}
export function ShowingBadge({ status }: { status: string | null }) {
  const s = showingStatus.safeParse(status);
  const value = s.success ? s.data : "pending";
  return (
    <Badge variant="outline" className={STATUS_STYLES[value]}>
      {STATUS_LABELS[value]}
    </Badge>
  );
}
export function ShowingPagination({
  page,
  total,
  size,
  onPage,
}: {
  page: number;
  total: number;
  size: number;
  onPage: (v: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / size));
  return (
    <div className="mt-6 flex items-center justify-between gap-3 text-sm">
      <span>
        Page {page} of {pages} · {total} {total === 1 ? "result" : "results"}
      </span>
      <div className="flex gap-2">
        <Button
          size="icon"
          variant="outline"
          aria-label="Previous page"
          title="Previous page"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft />
        </Button>
        <Button
          size="icon"
          variant="outline"
          aria-label="Next page"
          title="Next page"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
export function DeleteShowingDialog({
  open,
  onClose,
  onDelete,
  saving,
}: {
  open: boolean;
  onClose: () => void;
  onDelete: () => void;
  saving: boolean;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v && !saving) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete showing?</DialogTitle>
          <DialogDescription>
            This showing will be permanently deleted. This action cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={saving} onClick={onDelete}>
            {saving ? "Deleting…" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
export function RescheduleDialog({
  open,
  onClose,
  date,
  time,
  onDate,
  onTime,
  fullDates,
  currentDate,
  onSave,
  saving,
}: {
  open: boolean;
  onClose: () => void;
  date: string;
  time: string;
  onDate: (v: string) => void;
  onTime: (v: string) => void;
  fullDates: string[];
  currentDate: string;
  onSave: () => void;
  saving: boolean;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v && !saving) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reschedule showing</DialogTitle>
          <DialogDescription>Select a new date and time.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
        >
          <DateTimeFields
            date={date}
            time={time}
            onDate={onDate}
            onTime={onTime}
            fullDates={fullDates}
            currentDate={currentDate}
            disabled={saving}
          />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !date || !time}>
              {saving ? "Saving…" : "Reschedule"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
