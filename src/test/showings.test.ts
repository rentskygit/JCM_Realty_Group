import { describe, it, expect } from "vitest";
import {
  SHOWING_TIMES,
  scheduleInput,
  showingToday,
  showingDate,
  fullShowingDates,
  canReschedule,
  assertShowingScope,
  assertShowingDelete,
  showingClientsFilters,
  clientShowingsFilters,
  safeShowingReturn,
  formatShowing,
  MY_SHOWINGS_PAGE_SIZE,
  STAFF_SHOWINGS_PAGE_SIZE,
} from "@/lib/showings";
describe("Showing business rules", () => {
  it("paginates personal showings by fifteen", () => {
    expect(MY_SHOWINGS_PAGE_SIZE).toBe(15);
  });
  it("paginates staff clients by twenty", () => {
    expect(STAFF_SHOWINGS_PAGE_SIZE).toBe(20);
  });
  it("has exactly the thirteen hourly slots from 8 AM to 8 PM", () => {
    expect(SHOWING_TIMES).toEqual([
      "8:00 AM",
      "9:00 AM",
      "10:00 AM",
      "11:00 AM",
      "12:00 PM",
      "1:00 PM",
      "2:00 PM",
      "3:00 PM",
      "4:00 PM",
      "5:00 PM",
      "6:00 PM",
      "7:00 PM",
      "8:00 PM",
    ]);
  });
  it("rejects unscheduled time slots", () => {
    expect(scheduleInput.safeParse({ date: "2026-11-27", time: "8:30 AM" }).success).toBe(false);
  });
  it("uses Eastern date rather than the UTC calendar day", () => {
    expect(showingToday(new Date("2026-11-27T04:42:00Z"))).toBe("2026-11-26");
  });
  it("handles Eastern daylight savings", () => {
    expect(showingToday(new Date("2026-07-01T03:30:00Z"))).toBe("2026-06-30");
  });
  it("blocks days with at least three showings, including cancelled rows", () => {
    expect(
      fullShowingDates([
        { showing_date: "2026-11-27" },
        { showing_date: "2026-11-27" },
        { showing_date: "2026-11-27" },
        { showing_date: "2026-11-28" },
        { showing_date: "2026-11-28" },
      ]),
    ).toEqual(["2026-11-27"]);
  });
  it("permits rescheduling within the current full date", () => {
    expect(
      fullShowingDates(
        Array.from({ length: 3 }, () => ({ showing_date: "2026-11-27" })),
        "2026-11-27",
      ),
    ).toEqual([]);
  });
  it("allows client rescheduling only for pending and confirmed", () => {
    expect(["pending", "confirmed", "completed", "cancelled"].map(canReschedule)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
  it("permits an adviser to manage an assigned client", () => {
    expect(() => assertShowingScope(false, "adviser", "adviser")).not.toThrow();
  });
  it("denies another adviser's client", () => {
    expect(() => assertShowingScope(false, "adviser", "other")).toThrow(
      "You can only manage showings for your assigned clients.",
    );
  });
  it("denies an unassigned client without all access", () => {
    expect(() => assertShowingScope(false, "adviser", null)).toThrow();
  });
  it("permits all-access staff to manage an unassigned client", () => {
    expect(() => assertShowingScope(true, "manager", null)).not.toThrow();
  });
  it("denies deletion without showings_all", () => {
    expect(() => assertShowingDelete(false)).toThrow(
      "Showings All access is required to delete showings.",
    );
  });
  it("permits deletion with showings_all", () => {
    expect(() => assertShowingDelete(true)).not.toThrow();
  });
  it("rejects nonexistent calendar dates", () => {
    expect(showingDate.safeParse("2026-02-30").success).toBe(false);
  });
  it("defaults client list activity sort and page", () => {
    expect(showingClientsFilters.parse({})).toEqual({
      search: "",
      adviser: "all",
      minShowings: 1,
      sort: "latest",
      page: 1,
    });
  });
  it("defaults date and hour order to newest first", () => {
    expect(clientShowingsFilters.parse({}).sort).toBe("desc");
  });
  it("rejects inverted date filter ranges", () => {
    expect(
      clientShowingsFilters.safeParse({ dateFrom: "2026-11-28", dateTo: "2026-11-26" }).success,
    ).toBe(false);
  });
  it("preserves only apartment destinations for login", () => {
    expect(safeShowingReturn("/apartments/main-street")).toBe("/apartments/main-street");
    expect(safeShowingReturn("//evil.example")).toBe("/dashboard");
    expect(safeShowingReturn("/apartments/\\evil.example")).toBe("/dashboard");
  });
  it("formats the specified showing without a timezone shift", () => {
    expect(formatShowing("2026-11-26", "10:00 AM")).toBe("Nov 26, 2026 · 10:00 AM");
  });
});
