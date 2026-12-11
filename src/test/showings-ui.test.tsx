import { Suspense, type ReactNode } from "react";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const m = vi.hoisted(() => ({
  eligibility: vi.fn(),
  create: vi.fn(),
  mine: vi.fn(),
  reschedule: vi.fn(),
  remove: vi.fn(),
  navigate: vi.fn(),
  user: { id: "client" } as { id: string } | null,
  toast: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: m.user, loading: false }) }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => m.navigate,
  Link: ({
    children,
    to,
    search,
  }: {
    children: ReactNode;
    to: string;
    search?: { returnTo?: string };
  }) => (
    <a href={to + (search?.returnTo ? `?returnTo=${encodeURIComponent(search.returnTo)}` : "")}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/showings.functions", () => ({
  getShowingEligibility: m.eligibility,
  createMyShowing: m.create,
  listMyShowings: m.mine,
  rescheduleMyShowing: m.reschedule,
  deleteMyShowing: m.remove,
}));
vi.mock("sonner", () => ({ toast: { success: m.toast, error: m.toast } }));
vi.mock("@/components/site/SiteHeader", () => ({ SiteHeader: () => null }));
vi.mock("@/components/site/SiteFooter", () => ({ SiteFooter: () => null }));
vi.mock("@/lib/properties", () => ({ resolveImageUrl: () => null }));
vi.mock("@/components/showings/ShowingControls", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/showings/ShowingControls")>();
  return {
    ...actual,
    DateTimeFields: ({
      date,
      time,
      onDate,
      onTime,
    }: {
      date: string;
      time: string;
      onDate: (v: string) => void;
      onTime: (v: string) => void;
    }) => (
      <>
        <input aria-label="Date" value={date} onChange={(e) => onDate(e.target.value)} />
        <input aria-label="Time" value={time} onChange={(e) => onTime(e.target.value)} />
      </>
    ),
  };
});
import { ScheduleShowingButton } from "@/components/showings/ScheduleShowingButton";
import { MyShowingsPage } from "@/components/showings/MyShowingsPage";
const property = {
  id: "00000000-0000-4000-8000-000000000001",
  slug: "test-apartment",
  address: "100 Test Street",
  unit_type: "Unit 1",
  city: "Boston",
  state: "MA",
  rent: 1800,
  property_images: [],
};
const showing = {
  id: "00000000-0000-4000-8000-000000000002",
  user_id: "client",
  property_id: property.id,
  property,
  showing_date: "2031-12-02",
  showing_time: "10:00am / 10:30am",
  status: "pending",
  created_at: "2026-11-26T12:00:00Z",
};
function mount(node: ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <Suspense fallback={null}>{node}</Suspense>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  m.user = { id: "client" };
  m.eligibility.mockResolvedValue({ authenticated: true, hasQualification: true, fullDates: [] });
  m.create.mockResolvedValue("new-id");
  m.reschedule.mockResolvedValue(true);
  m.remove.mockResolvedValue(true);
  m.mine.mockResolvedValue({ rows: [showing], total: 1, fullDates: [] });
});
afterEach(cleanup);
describe("Showing client actions", () => {
  it("keeps a guest's apartment as the sign-in destination", async () => {
    m.user = null;
    mount(<ScheduleShowingButton property={property} />);
    fireEvent.click(screen.getByRole("button", { name: "Schedule a showing" }));
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe(
      "/login?returnTo=%2Fapartments%2Ftest-apartment",
    );
    expect(m.eligibility).not.toHaveBeenCalled();
  });
  it("does not offer reservation before a qualification exists", async () => {
    m.eligibility.mockResolvedValue({
      authenticated: true,
      hasQualification: false,
      fullDates: [],
    });
    mount(<ScheduleShowingButton property={property} />);
    fireEvent.click(screen.getByRole("button", { name: "Schedule a showing" }));
    await screen.findByRole("link", { name: "Go to qualification" });
    expect(m.create).not.toHaveBeenCalled();
  });
  it("sends the selected property, date and allowed time", async () => {
    mount(<ScheduleShowingButton property={property} />);
    fireEvent.click(screen.getByRole("button", { name: "Schedule a showing" }));
    await screen.findByLabelText("Date");
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2031-12-02" } });
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "10:00am / 10:30am" } });
    fireEvent.click(screen.getByRole("button", { name: "Schedule" }));
    await waitFor(() =>
      expect(m.create).toHaveBeenCalledWith({
        data: { propertyId: property.id, date: "2031-12-02", time: "10:00am / 10:30am" },
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
  it("keeps the dialog open and displays an unchanged trigger error", async () => {
    m.create.mockRejectedValue(new Error("This client already has 3 showings on that day."));
    mount(<ScheduleShowingButton property={property} />);
    fireEvent.click(screen.getByRole("button", { name: "Schedule a showing" }));
    await screen.findByLabelText("Date");
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2031-12-02" } });
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "10:00am / 10:30am" } });
    fireEvent.click(screen.getByRole("button", { name: "Schedule" }));
    await waitFor(() =>
      expect(m.toast).toHaveBeenCalledWith("This client already has 3 showings on that day."),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
  it("reschedules only the selected showing", async () => {
    mount(<MyShowingsPage page={1} />);
    fireEvent.click(await screen.findByRole("button", { name: "Reschedule" }));
    fireEvent.click(screen.getByRole("button", { name: "Date" }));
    fireEvent.click(await screen.findByRole("button", { name: /December 3rd, 2031/ }));
    const submit = screen.getAllByRole("button", { name: "Reschedule" }).at(-1);
    if (!submit) throw new Error("Missing reschedule action");
    fireEvent.click(submit);
    await waitFor(() =>
      expect(m.reschedule).toHaveBeenCalledWith({
        data: { id: showing.id, date: "2031-12-03", time: "10:00am / 10:30am" },
      }),
    );
  });
  it("does not delete on cancel and refreshes the list after confirming deletion", async () => {
    mount(<MyShowingsPage page={1} />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(m.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    m.mine.mockResolvedValue({ rows: [], total: 0, fullDates: [] });
    const buttons = screen.getAllByRole("button", { name: "Delete" });
    const confirm = buttons.at(-1);
    if (!confirm) throw new Error("Missing confirmation action");
    fireEvent.click(confirm);
    await waitFor(() => expect(m.remove).toHaveBeenCalledWith({ data: { id: showing.id } }));
    await waitFor(() => expect(m.mine).toHaveBeenCalledTimes(2));
  });
});
