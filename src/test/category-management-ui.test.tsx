import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => ({ save: vi.fn(), remove: vi.fn(), navigate: vi.fn(), queryData: {} as Record<string, unknown> }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>, useNavigate: () => mocks.navigate, useRouter: () => ({ invalidate: vi.fn() }) }));
vi.mock("@/lib/admin-categories.functions", () => ({ saveAdminCategory: mocks.save, deleteAdminCategory: mocks.remove, listAdminCategories: vi.fn(), getAdminCategory: vi.fn() }));
vi.mock("@tanstack/react-query", async (importOriginal) => ({ ...await importOriginal<typeof import("@tanstack/react-query")>(), useSuspenseQuery: ({ queryKey }: { queryKey: string[] }) => ({ data: mocks.queryData[queryKey[0] ?? ""] }) }));
import { CategoryForm } from "@/components/admin/CategoryForm";
import { CategoriesList } from "@/components/admin/CategoriesList";

const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const category = { id, name: "Studio", slug: "studio", icon: "bi-house", description: "Small units", sort_order: 2, is_active: true, properties_count: 3 };
function mount(children: ReactNode) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>{children}</QueryClientProvider>);
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  mocks.queryData = { "admin-category": category, "admin-categories": [category] };
  mocks.save.mockResolvedValue({ id });
  mocks.remove.mockResolvedValue({ id });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("category management", () => {
  it("creates a category with requested defaults and returns to the list", async () => {
    mount(<CategoryForm id={null} />);
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: "One bedroom" } });
    fireEvent.click(screen.getByRole("button", { name: "Save category" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith({ data: { id: null, values: { name: "One bedroom", icon: "bi-house", description: "", sort_order: 0, is_active: true } } }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/admin/categories" }));
  });
  it("saves the icon chosen in the picker", async () => {
    mount(<CategoryForm id={null} />);
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: "One bedroom" } });
    fireEvent.click(screen.getByLabelText("Icon"));
    fireEvent.change(screen.getByRole("textbox", { name: "Search icons" }), { target: { value: "key" } });
    fireEvent.click(screen.getByRole("button", { name: "key fill" }));
    fireEvent.click(screen.getByRole("button", { name: "Save category" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith({ data: { id: null, values: { name: "One bedroom", icon: "bi-key-fill", description: "", sort_order: 0, is_active: true } } }));
  });
  it("shows the category icon glyph in the list", () => {
    const { container } = mount(<CategoriesList />);
    expect(container.querySelector("i.bi.bi-house.text-xl")).not.toBeNull();
  });
  it("rejects an empty name without saving", async () => {
    mount(<CategoryForm id={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Save category" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save category" })).not.toBeDisabled());
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
  it("prefills editing and saves changed order and active state", async () => {
    mount(<CategoryForm id={id} />);
    fireEvent.change(screen.getByLabelText("Sort order"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Active" }));
    fireEvent.click(screen.getByRole("button", { name: "Save category" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith({ data: { id, values: { name: "Studio", icon: "bi-house", description: "Small units", sort_order: 5, is_active: false } } }));
  });
  it("retains edits and does not navigate when saving fails", async () => {
    mocks.save.mockRejectedValue(new Error("A category with this name already exists"));
    mount(<CategoryForm id={id} />);
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: "Lofts" } });
    fireEvent.click(screen.getByRole("button", { name: "Save category" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("button", { name: "Save category" })).not.toBeDisabled());
    expect(screen.getByLabelText(/Name/)).toHaveValue("Lofts");
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
  it("does not delete before confirmation or after cancellation", async () => {
    mount(<CategoriesList />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Studio" }));
    await screen.findByRole("alertdialog");
    expect(mocks.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(mocks.remove).not.toHaveBeenCalled();
  });
  it("deletes only the confirmed category", async () => {
    mount(<CategoriesList />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Studio" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Delete$/ }));
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith({ data: { id } }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });
  it("keeps the confirmation open when properties block deletion", async () => {
    mocks.remove.mockRejectedValue(new Error("Properties in this category block deletion"));
    mount(<CategoriesList />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Studio" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Delete$/ }));
    await waitFor(() => expect(mocks.remove).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("button", { name: /^Delete$/ })).not.toBeDisabled());
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });
});