import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { AdminLayout } from "@/components/AdminLayout";

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { email: "admin@example.test" }, profile: { name: "Test administrator", role: "admin" } }) }));
afterEach(cleanup);

describe("shared admin layout navigation", () => {
  it("retains one layout across every admin page and links Dashboard outside it", async () => {
    const root = createRootRoute({ component: Outlet });
    const admin = createRoute({ getParentRoute: () => root, path: "admin", component: AdminLayout });
    const properties = createRoute({ getParentRoute: () => admin, path: "properties", component: Outlet });
    const propertyChildren = ["/", "new", "$id/edit"].map((path) => createRoute({ getParentRoute: () => properties, path, component: () => <div data-testid="page-content">Page content</div> }));
    const paths = ["categories", "clients", "showings", "users"];
    const children = paths.map((path) => createRoute({ getParentRoute: () => admin, path, component: () => <div data-testid="page-content">Page content</div> }));
    const dashboard = createRoute({ getParentRoute: () => root, path: "dashboard", component: () => <div>Account dashboard</div> });
    const router = createRouter({ routeTree: root.addChildren([admin.addChildren([properties.addChildren(propertyChildren), ...children]), dashboard]), history: createMemoryHistory({ initialEntries: ["/admin/properties"] }) });
    render(<RouterProvider router={router} />);
    await screen.findByTestId("page-content");
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    for (const path of ["/admin/properties/new", "/admin/properties/example-id/edit", "/admin/categories", "/admin/clients", "/admin/showings", "/admin/users", "/admin/properties"]) {
      await act(async () => { await router.navigate({ to: path }); });
      await waitFor(() => expect(router.state.location.pathname).toBe(path));
      // Local collapse state survives navigation: the shared parent was not remounted.
      expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
      expect(screen.getByTestId("page-content")).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    for (const [name, path] of [["Categories", "/admin/categories"], ["Clients", "/admin/clients"], ["Showings", "/admin/showings"], ["Users", "/admin/users"], ["Properties", "/admin/properties"]]) {
      if (!name || !path) throw new Error("Missing navigation test case");
      fireEvent.click(screen.getByRole("link", { name }));
      await waitFor(() => expect(router.state.location.pathname).toBe(path));
    }
    fireEvent.click(screen.getByRole("link", { name: "Dashboard" }));
    await screen.findByText("Account dashboard");
    expect(router.state.location.pathname).toBe("/dashboard");
    expect(screen.queryByRole("complementary", { name: "Admin sidebar" })).not.toBeInTheDocument();
  });
});