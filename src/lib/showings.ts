import { z } from "zod";
import { SHOWING_TIMES } from "@/lib/forms/qualification-schema";
export { SHOWING_TIMES };
export const MY_SHOWINGS_PAGE_SIZE = 15;
export const STAFF_SHOWINGS_PAGE_SIZE = 20;
export const STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
};
export const STATUS_STYLES = {
  pending: "border-warning-border bg-warning text-warning-foreground",
  confirmed: "border-brand-blue/20 bg-brand-blue/10 text-brand-blue",
  completed: "border-success/20 bg-success/10 text-success",
  cancelled: "border-destructive/20 bg-destructive/10 text-destructive",
};
export const showingStatus = z.enum(["pending", "confirmed", "completed", "cancelled"]);
export type ShowingStatus = z.infer<typeof showingStatus>;
export function showingToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export function formatShowing(date: string, time: string) {
  return `${new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`))} · ${time}`;
}
export function canReschedule(status: string | null) {
  return status === "pending" || status === "confirmed";
}
export function fullShowingDates(rows: { showing_date: string }[], excludeDate?: string) {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.showing_date, (counts.get(row.showing_date) ?? 0) + 1);
  return [...counts]
    .filter(([d, n]) => n >= 3 && d !== excludeDate)
    .map(([d]) => d)
    .sort();
}
export function assertShowingScope(all: boolean, actor: string, assigned: string | null) {
  if (!all && actor !== assigned)
    throw Object.assign(new Error("You can only manage showings for your assigned clients."), {
      statusCode: 403,
    });
}
export function assertShowingDelete(all: boolean) {
  if (!all)
    throw Object.assign(new Error("Showings All access is required to delete showings."), {
      statusCode: 403,
    });
}
export const showingDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Please select a valid date.")
  .refine((d) => {
    const date = new Date(`${d}T12:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === d;
  }, "Please select a valid date.");
export const scheduleInput = z.object({
  date: showingDate,
  time: z.string().refine((t) => SHOWING_TIMES.includes(t), "Please select a valid showing time."),
});
export function assertShowingDate(date: string) {
  if (date < showingToday()) throw new Error("The showing date must be today or later.");
}
export const pageInput = z.object({ page: z.coerce.number().int().min(1).max(100000).default(1) });
export const showingClientsFilters = pageInput.extend({
  search: z.string().trim().max(100).default(""),
  adviser: z.enum(["all", "unassigned"]).or(z.uuid()).default("all"),
  minShowings: z.coerce.number().int().min(1).max(100000).default(1),
  sort: z.enum(["latest", "name_asc", "showings_desc"]).default("latest"),
});
export type ShowingClientsFilters = z.infer<typeof showingClientsFilters>;
export const clientShowingsFilters = z
  .object({
    status: showingStatus.or(z.literal("all")).default("all"),
    dateFrom: showingDate.or(z.literal("")).default(""),
    dateTo: showingDate.or(z.literal("")).default(""),
    propertyId: z.uuid().or(z.literal("all")).default("all"),
    sort: z.enum(["desc", "asc"]).default("desc"),
  })
  .refine(
    (v) => !v.dateFrom || !v.dateTo || v.dateFrom <= v.dateTo,
    "From date must be before To date.",
  );
export type ClientShowingsFilters = z.infer<typeof clientShowingsFilters>;
export const showingClientRow = z.object({
  id: z.uuid(),
  company_id: z.uuid().nullable().optional().default(null),
  company_name: z.string().nullable().optional().default(null),
  name: z.string().nullable(),
  email: z.string().nullable(),
  assigned_adviser_id: z.uuid().nullable(),
  adviser_name: z.string().nullable(),
  total: z.number(),
  last_created: z.string().nullable(),
  has_qualification: z.boolean(),
  has_application: z.boolean(),
});
export const showingClientsPage = z.object({ rows: z.array(showingClientRow), total: z.number() });
export type ShowingClient = z.infer<typeof showingClientRow>;
export type ShowingProperty = {
  id: string;
  address: string;
  slug: string;
  unit_type: string;
  city: string | null;
  state: string | null;
  rent: number | null;
  property_images: { image_path: string; is_primary: boolean | null; sort_order: number | null }[];
};
export type Showing = {
  id: string;
  user_id: string;
  property_id: string;
  showing_date: string;
  showing_time: string;
  status: string | null;
  created_at: string | null;
  property: ShowingProperty | null;
};
export const showingProjection =
  "id,user_id,property_id,showing_date,showing_time,status,created_at,property:properties(id,address,slug,unit_type,city,state,rent,property_images(image_path,is_primary,sort_order))";
export function safeShowingReturn(value: unknown): string {
  return typeof value === "string" && /^\/apartments\/[^/?#\\]+$/.test(value)
    ? value
    : "/dashboard";
}
