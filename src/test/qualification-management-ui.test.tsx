import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { voucherQualification } from "./qualification-fixtures";
const mocks = vi.hoisted(() => ({
  check: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  navigate: vi.fn(),
  invalidate: vi.fn().mockResolvedValue(undefined),
  qualification: {
    id: "q1",
    user_id: null,
    last_edited_by: null,
    data: {},
    created_at: null,
    updated_at: null,
    submitted_at: null,
    applicant: null,
    editor: null,
  },
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
  useNavigate: () => mocks.navigate,
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: mocks.invalidate }),
  useSuspenseQuery: (opts: { kind: string }) => ({
    data:
      opts.kind === "clients"
        ? [
            { id: "client-1", name: "Client One", email: "one@example.test" },
            { id: "client-2", name: "Client Two", email: "two@example.test" },
          ]
        : mocks.qualification,
  }),
}));
vi.mock("@/lib/qualifications-query", () => ({
  clientUsersQuery: { kind: "clients" },
  qualificationQuery: () => ({ kind: "qualification" }),
  qualificationsQuery: () => ({ kind: "list" }),
}));
vi.mock("@/lib/qualifications.functions", () => ({
  checkUserQualification: mocks.check,
  createQualification: mocks.create,
  updateQualification: mocks.update,
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "staff" } }) }));
vi.mock("@/components/qualifications/QualificationsSyncPanel", () => ({
  QualificationsSyncPanel: () => null,
}));
vi.mock("@/components/qualifications/QualificationPages", () => ({
  qualificationRecord: (q: unknown) => q,
}));
vi.mock("@/components/qualifications/QualificationWizard", () => ({
  QualificationWizard: ({
    onSubmit,
    submitDisabled,
  }: {
    onSubmit: (d: Record<string, unknown>) => Promise<void>;
    submitDisabled: boolean;
  }) => (
    <button disabled={submitDisabled} onClick={() => void onSubmit(voucherQualification)}>
      Submit
    </button>
  ),
}));
import {
  AdminQualificationNew,
  AdminQualificationEdit,
} from "@/components/qualifications/AdminQualificationPages";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.check.mockResolvedValue(null);
  mocks.create.mockResolvedValue("created");
  mocks.update.mockResolvedValue("q1");
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
async function selectClient() {
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Assign to user (optional)" }), {
    key: "ArrowDown",
  });
  const option = await screen.findByRole("option", { name: /Client One/ });
  await act(async () => { fireEvent.click(option); });
}
describe("Staff qualification assignment", () => {
  it("creates a walk-in without a linked user", async () => {
    render(<AdminQualificationNew />);
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() =>
      expect(mocks.create).toHaveBeenCalledWith({
        data: { userId: null, data: voucherQualification },
      }),
    );
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith({
        to: "/admin/qualifications/$id",
        params: { id: "created" },
      }),
    );
  });
  it("offers editing the existing qualification instead of creating a duplicate", async () => {
    mocks.check.mockResolvedValue("existing");
    render(<AdminQualificationNew />);
    await selectClient();
    await screen.findByRole("dialog");
    expect(mocks.create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Edit existing" }));
    expect(mocks.navigate).toHaveBeenCalledWith({
      to: "/admin/qualifications/$id/edit",
      params: { id: "existing" },
    });
  });
  it("requires explicit overwrite confirmation when reassigning an edit", async () => {
    mocks.check.mockResolvedValue("existing");
    render(<AdminQualificationEdit id="q1" />);
    await selectClient();
    const checkbox = await screen.findByRole("checkbox", { name: /Yes, overwrite/ });
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith({
        data: { id: "q1", userId: "client-1", data: voucherQualification, confirmOverwrite: true },
      }),
    );
  });
  it("resets duplicate selection to walk-in when cancelled", async () => {
    mocks.check.mockResolvedValue("existing");
    render(<AdminQualificationNew />);
    await selectClient();
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() =>
      expect(mocks.create).toHaveBeenCalledWith({
        data: { userId: null, data: voucherQualification },
      }),
    );
  });
  it("blocks submission if checking the linked user fails", async () => {
    mocks.check.mockRejectedValue(new Error("Check failed"));
    render(<AdminQualificationNew />);
    await selectClient();
    await screen.findByRole("alert");
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
