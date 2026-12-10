import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { SiteLayout } from "@/components/site/SiteLayout";
import { SiteHeader } from "@/components/site/SiteHeader";

const mocks = vi.hoisted(() => ({
  state: { user: { email: "admin@example.test" } as { email: string } | null, profile: { name: "Test administrator", role: "admin" } as { name: string; role: string } | null, loading: false, modules: ["properties", "categories", "clients", "clients_assign", "qualifications", "applications", "showings", "showings_all", "users", "roles"] as string[] },
  listeners: new Set<() => void>(),
  signOut: vi.fn(),
}));
vi.mock("@/components/site/ChatbotWidget", () => ({ ChatbotWidget: () => null }));
vi.mock("@/hooks/useAuth", async () => {
  const { useSyncExternalStore } = await import("react");
  return { useAuth: () => ({ ...useSyncExternalStore((callback) => { mocks.listeners.add(callback); return () => { mocks.listeners.delete(callback); }; }, () => mocks.state), signOut: mocks.signOut }) };
});
beforeEach(() => {
  mocks.state = { user: { email: "admin@example.test" }, profile: { name: "Test administrator", role: "admin" }, loading: false, modules: ["properties", "categories", "clients", "clients_assign", "qualifications", "applications", "showings", "showings_all", "users", "roles"] };
  mocks.signOut.mockImplementation(async () => {
    mocks.state = { user: null, profile: null, loading: false, modules: [] };
    mocks.listeners.forEach((listener) => listener());
  });
});
afterEach(cleanup);

function setup() {
    const root = createRootRoute({ component: SiteLayout });
    const admin = createRoute({ getParentRoute: () => root, path: "admin", component: Outlet });
    const properties = createRoute({ getParentRoute: () => admin, path: "properties", component: Outlet });
    const propertyChildren = ["/", "new", "$id/edit"].map((path) => createRoute({ getParentRoute: () => properties, path, component: () => <div data-testid="page-content">Page content</div> }));
    const paths = ["categories", "clients", "showings", "users", "roles"];
    const children = paths.map((path) => createRoute({ getParentRoute: () => admin, path, component: () => <div data-testid="page-content">Page content</div> }));
    const publicPages = ["/", "apartments", "dashboard", "profile", "login", "register", "forgot-password", "reset-password"].map((path) => createRoute({ getParentRoute: () => root, path, component: () => <><SiteHeader /><div data-testid="page-content">Public or account content</div></> }));
    const router = createRouter({ routeTree: root.addChildren([admin.addChildren([properties.addChildren(propertyChildren), ...children]), ...publicPages]), history: createMemoryHistory({ initialEntries: ["/"] }) });
    render(<RouterProvider router={router} />);
    return router;
}

describe("site-wide administrator navigation", () => {
  it("limits module users to permitted menu items without property administration", async () => {
    Object.assign(mocks.state, { profile: { name: "Adviser", role: "adviser" }, modules: ["clients", "showings"] });
    setup();
    await screen.findByTestId("page-content");
    expect(screen.getByRole("complementary", { name: "Admin sidebar" })).toBeInTheDocument();
    for (const name of ["Home", "Apartments", "Dashboard", "Clients", "Showings"]) expect(screen.getByRole("link", { name })).toBeInTheDocument();
    for (const name of ["Properties", "Categories", "Users", "Roles & Permissions"]) expect(screen.queryByRole("link", { name })).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Public navigation" })).not.toBeInTheDocument();
  });
  it("retains one sidebar across public, account, and all admin pages", async () => {
    const router = setup();
    await screen.findByTestId("page-content");
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    for (const path of ["/apartments", "/dashboard", "/profile", "/login", "/register", "/forgot-password", "/reset-password", "/admin/properties/new", "/admin/properties/example-id/edit", "/admin/categories", "/admin/clients", "/admin/showings", "/admin/users", "/admin/properties", "/"]) {
      await act(async () => { await router.navigate({ to: path }); });
      await waitFor(() => expect(router.state.location.pathname).toBe(path));
      // Local collapse state survives navigation: the shared parent was not remounted.
      expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
      expect(screen.getByTestId("page-content")).toBeInTheDocument();
      expect(screen.getAllByRole("complementary", { name: "Admin sidebar" })).toHaveLength(1);
      expect(screen.queryByRole("navigation", { name: "Public navigation" })).not.toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    for (const [name, path] of [["Categories", "/admin/categories"], ["Clients", "/admin/clients"], ["Showings", "/admin/showings"], ["Users", "/admin/users"], ["Properties", "/admin/properties"]]) {
      if (!name || !path) throw new Error("Missing navigation test case");
      fireEvent.click(screen.getByRole("link", { name }));
      await waitFor(() => expect(router.state.location.pathname).toBe(path));
    }
    fireEvent.click(screen.getByRole("link", { name: "Dashboard" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard"));
    expect(router.state.location.pathname).toBe("/dashboard");
    expect(screen.getByRole("complementary", { name: "Admin sidebar" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Back to site" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("data-status", "active");
    expect(screen.getByRole("link", { name: "Properties" })).not.toHaveAttribute("data-status", "active");
    expect(screen.getByRole("complementary", { name: "Admin sidebar" })).toBeInTheDocument();
  });

  it.each(["guest", "client"])("preserves public navigation for a %s on home and apartments", async (kind) => {
    mocks.state = { user: kind === "guest" ? null : { email: "client@example.test" }, profile: kind === "guest" ? null : { name: "Client", role: "client" }, loading: false, modules: [] };
    const router = setup();
    for (const path of ["/", "/apartments"]) {
      await act(async () => { await router.navigate({ to: path }); });
      await screen.findByRole("navigation", { name: "Public navigation" });
      expect(screen.queryByRole("complementary", { name: "Admin sidebar" })).not.toBeInTheDocument();
    }
  });

  it("restores public navigation immediately after signing out", async () => {
    const router = setup();
    await screen.findByRole("button", { name: "Sign out" });
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await screen.findByRole("navigation", { name: "Public navigation" });
    expect(mocks.signOut).toHaveBeenCalledOnce();
    expect(screen.queryByRole("complementary", { name: "Admin sidebar" })).not.toBeInTheDocument();
    await act(async () => { await router.navigate({ to: "/apartments" }); });
    expect(screen.getByRole("navigation", { name: "Public navigation" })).toBeInTheDocument();
  });
});