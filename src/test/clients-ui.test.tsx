import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { defaultClientsFilters } from "@/lib/clients";
const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const m = vi.hoisted(() => ({
  assign: vi.fn(),
  navigate: vi.fn(),
  invalidate: vi.fn().mockResolvedValue(undefined),
  allowed: true,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (f: unknown) => f }));
vi.mock("@/components/admin/ClientDetailPage", () => ({ ClientView: () => null }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => m.navigate,
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: m.invalidate }),
  useSuspenseQuery: (q: { key: string }) => ({
    data:
      q.key === "list"
        ? {
            rows: [
              {
                id,
                name: "Alex",
                email: "alex@example.test",
                phone: "+16175550123",
                status: "new",
                qualification_id: id,
                application_id: null,
                assigned_adviser_id: null,
                property_of_interest_id: null,
                property: null,
                agent: null,
              },
            ],
            total: 1,
          }
        : [],
  }),
}));
vi.mock("@/lib/clients-query", () => ({
  clientsQuery: () => ({ key: "list" }),
  agentsQuery: { key: "agents" },
  clientPropertiesQuery: { key: "properties" },
}));
vi.mock("@/lib/clients.functions", () => ({ assignClient: m.assign, setClientProperty: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ hasModule: () => m.allowed }) }));
import { ClientsPage } from "@/components/admin/ClientsPage";
beforeEach(() => {
  vi.clearAllMocks();
  m.allowed = true;
  m.assign.mockResolvedValue(true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("Client management", () => {
  it("keeps filter values in the URL on Filter and Clear", () => {
    render(<ClientsPage filters={defaultClientsFilters} />);
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "Alex" } });
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    expect(m.navigate).toHaveBeenCalledWith({
      to: "/admin/clients",
      search: { ...defaultClientsFilters, search: "Alex" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(m.navigate).toHaveBeenLastCalledWith({
      to: "/admin/clients",
      search: defaultClientsFilters,
    });
  });
  it("saves explicit unassigned values and refreshes the list", async () => {
    render(<ClientsPage filters={defaultClientsFilters} />);
    fireEvent.click(screen.getByRole("button", { name: "Assign Alex" }));
    await screen.findByRole("dialog");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save assignment" })));
    expect(m.assign).toHaveBeenCalledWith({
      data: { clientId: id, agentId: null, propertyId: null },
    });
    expect(m.invalidate).toHaveBeenCalledWith({ queryKey: ["clients"] });
  });
  it("hides assignment and qualification actions without their modules", () => {
    m.allowed = false;
    render(<ClientsPage filters={defaultClientsFilters} />);
    expect(screen.queryByRole("button", { name: "Assign Alex" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View qualification" })).not.toBeInTheDocument();
  });
  it("retains the modal when saving fails", async () => {
    m.assign.mockRejectedValue(new Error("Denied"));
    render(<ClientsPage filters={defaultClientsFilters} />);
    fireEvent.click(screen.getByRole("button", { name: "Assign Alex" }));
    fireEvent.click(screen.getByRole("button", { name: "Save assignment" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(m.invalidate).not.toHaveBeenCalled();
  });
});
