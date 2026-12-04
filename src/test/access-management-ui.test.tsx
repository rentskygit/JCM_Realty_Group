import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
const mocks = vi.hoisted(() => ({
  saveRole: vi.fn(),
  deleteRole: vi.fn(),
  saveUser: vi.fn(),
  deleteUser: vi.fn(),
  refresh: vi.fn(),
  data: {} as Record<string, unknown>,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/access.functions", () => ({
  saveAccessRole: mocks.saveRole,
  deleteAccessRole: mocks.deleteRole,
  saveAccessUser: mocks.saveUser,
  deleteAccessUser: mocks.deleteUser,
  listAccessRoles: vi.fn(),
  listAccessUsers: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
    isAdmin: true,
    isSuperAdmin: true,
    refreshProfile: mocks.refresh,
  }),
}));
vi.mock("@tanstack/react-query", async (original) => ({
  ...(await original<typeof import("@tanstack/react-query")>()),
  useSuspenseQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data: mocks.data[queryKey[0] ?? ""],
  }),
}));
import { RolesPage } from "@/components/admin/RolesPage";
import { UsersPage } from "@/components/admin/UsersPage";
const id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const roles = ["client", "adviser", "manager", "admin", "super_admin"].map((slug) => ({
  slug,
  name: slug === "super_admin" ? "Super Admin" : slug.charAt(0).toUpperCase() + slug.slice(1),
  description: "",
  is_active: true,
  is_system: true,
  users_count: 1,
}));
const modules = ["clients", "showings", "showings_all", "users", "roles"].map((key) => ({
  key,
  name:
    key === "showings_all" ? "Showings — All Access" : key.charAt(0).toUpperCase() + key.slice(1),
  description: key,
  is_active: true,
  parent_key: null,
}));
const roleModules = [
  { role: "adviser", module_key: "clients" },
  { role: "manager", module_key: "showings" },
];
const user = {
  id,
  name: "Test Adviser",
  email: "adviser@example.test",
  phone: "+16175550123",
  roles: ["adviser"],
  overrides: [
    { module_key: "clients", granted: false },
    { module_key: "showings", granted: true },
  ],
  can_view_all_showings: false,
};
function mount(node: ReactNode) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {node}
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  mocks.refresh.mockResolvedValue(undefined);
  mocks.saveRole.mockResolvedValue({});
  mocks.saveUser.mockResolvedValue({});
  mocks.deleteRole.mockResolvedValue({});
  mocks.deleteUser.mockResolvedValue({});
  mocks.data = {
    "access-roles": { roles, modules, roleModules },
    "access-users": { roles, modules, roleModules, users: [user] },
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("access management forms", () => {
  it("creates a role with a generated immutable slug and selected modules", async () => {
    mount(<RolesPage />);
    fireEvent.click(screen.getByRole("button", { name: "New role" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Leasing Team" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Clients" }));
    fireEvent.click(screen.getByRole("button", { name: "Save role" }));
    await waitFor(() =>
      expect(mocks.saveRole).toHaveBeenCalledWith({
        data: {
          name: "Leasing Team",
          slug: "leasing_team",
          description: "",
          create: true,
          active: true,
          modules: ["clients"],
        },
      }),
    );
  });
  it("preserves system-role slugs while editing descriptions", async () => {
    mount(<RolesPage />);
    fireEvent.click(screen.getByRole("button", { name: "Edit Adviser" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Leasing Adviser" } });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "Assigned clients" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save role" }));
    await waitFor(() =>
      expect(mocks.saveRole).toHaveBeenCalledWith({
        data: expect.objectContaining({
          slug: "adviser",
          description: "Assigned clients",
          create: false,
        }),
      }),
    );
  });
  it("searches users by email", () => {
    mount(<UsersPage />);
    fireEvent.change(screen.getByRole("textbox", { name: "Search users by name or email" }), {
      target: { value: "absent" },
    });
    expect(screen.queryByRole("button", { name: "Edit Test Adviser" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Search users by name or email" }), {
      target: { value: "adviser@example" },
    });
    expect(screen.getByRole("button", { name: "Edit Test Adviser" })).toBeInTheDocument();
  });
  it("prefills effective module access and submits the selected exceptions", async () => {
    mount(<UsersPage />);
    fireEvent.click(screen.getByRole("button", { name: "Edit Test Adviser" }));
    expect(screen.getByRole("checkbox", { name: /Clients/ })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Showings" })).toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: /Clients/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save user" }));
    await waitFor(() =>
      expect(mocks.saveUser).toHaveBeenCalledWith({
        data: expect.objectContaining({ id, roles: ["adviser"], modules: ["showings", "clients"] }),
      }),
    );
  });
  it("preselects role defaults when roles change and lets them be removed", async () => {
    mount(<UsersPage />);
    fireEvent.click(screen.getByRole("button", { name: "Edit Test Adviser" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Adviser" }));
    // Showings was an extra permission chosen for this user, so it stays.
    expect(screen.getByRole("checkbox", { name: "Showings" })).toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "Adviser" }));
    expect(screen.getByRole("checkbox", { name: /Clients/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Clients/ })).toBeEnabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /Clients/ }));
    expect(screen.getByRole("checkbox", { name: /Clients/ })).not.toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Save user" }));
    await waitFor(() =>
      expect(mocks.saveUser).toHaveBeenCalledWith({
        data: expect.objectContaining({ id, roles: ["adviser"], modules: ["showings"] }),
      }),
    );
  });
  it("only deletes a user after confirmation", async () => {
    mount(<UsersPage />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Test Adviser" }));
    expect(mocks.deleteUser).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete user" }));
    await waitFor(() => expect(mocks.deleteUser).toHaveBeenCalledWith({ data: { id } }));
  });
  it("retains the deletion dialog when dependent records block deletion", async () => {
    mocks.deleteUser.mockRejectedValue(new Error("Cannot delete: user has showings"));
    mount(<UsersPage />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Test Adviser" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete user" }));
    await waitFor(() => expect(mocks.deleteUser).toHaveBeenCalled());
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });
});
