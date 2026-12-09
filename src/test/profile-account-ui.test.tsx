import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
const m = vi.hoisted(() => ({
  save: vi.fn(),
  update: vi.fn(),
  login: vi.fn(),
  resend: vi.fn(),
  refresh: vi.fn(),
  state: {
    user: {
      id: "client",
      email: "old@example.test",
      new_email: "",
      created_at: "2026-01-01T00:00:00Z",
    },
    profile: { name: "Alex", phone: "+16175550123", role: "client" },
  },
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (f: unknown) => f }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}));
vi.mock("@tanstack/react-query", () => ({ useSuspenseQuery: () => ({ data: null }) }));
vi.mock("@/lib/qualifications-query", () => ({ myQualificationQuery: {} }));
vi.mock("@/lib/profile.functions", () => ({ savePersonalProfile: m.save }));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ ...m.state, refreshProfile: m.refresh, isSuperAdmin: false }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      refreshSession: vi.fn().mockResolvedValue({ error: null }),
      updateUser: m.update,
      signInWithPassword: m.login,
      resend: m.resend,
    },
  },
}));
vi.mock("@/components/site/SiteHeader", () => ({ SiteHeader: () => null }));
vi.mock("@/components/applications/ApplicationDocuments", () => ({
  ApplicationDocuments: () => null,
}));
vi.mock("@/components/site/SiteFooter", () => ({ SiteFooter: () => null }));
import { ProfilePage } from "@/components/account/ProfilePage";
beforeEach(() => {
  vi.clearAllMocks();
  m.state.user.new_email = "";
  m.save.mockResolvedValue(true);
  m.update.mockResolvedValue({ error: null });
  m.login.mockResolvedValue({ error: null });
  m.resend.mockResolvedValue({ error: null });
  m.refresh.mockResolvedValue(undefined);
});
afterEach(cleanup);
async function emailDialog() {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.test" } });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  return screen.findByRole("dialog");
}
describe("Personal account actions", () => {
  it("saves only name/phone to the profile and metadata", async () => {
    render(<ProfilePage />);
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Alex Rivera" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(m.save).toHaveBeenCalledWith({ data: { name: "Alex Rivera", phone: "+16175550123" } }),
    );
    expect(m.update).toHaveBeenCalledWith({ data: { name: "Alex Rivera", phone: "+16175550123" } });
  });
  it("verifies the password before requesting the new email", async () => {
    render(<ProfilePage />);
    const d = await emailDialog();
    expect(m.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ email: expect.anything() }),
      expect.anything(),
    );
    fireEvent.change(within(d).getByLabelText("Current password"), {
      target: { value: "current-password" },
    });
    fireEvent.click(within(d).getByRole("button", { name: "Confirm email change" }));
    await waitFor(() =>
      expect(m.login).toHaveBeenCalledWith({
        email: "old@example.test",
        password: "current-password",
      }),
    );
    await waitFor(() =>
      expect(m.update).toHaveBeenCalledWith(
        { email: "new@example.test" },
        { emailRedirectTo: "http://localhost:3000/profile" },
      ),
    );
    expect(m.login.mock.invocationCallOrder[0]).toBeLessThan(
      m.update.mock.invocationCallOrder[1] ?? 0,
    );
  });
  it("does not request an email change when the password is incorrect", async () => {
    m.login.mockResolvedValue({ error: { message: "wrong" } });
    render(<ProfilePage />);
    const d = await emailDialog();
    fireEvent.change(within(d).getByLabelText("Current password"), { target: { value: "bad" } });
    fireEvent.click(within(d).getByRole("button", { name: "Confirm email change" }));
    await within(d).findByRole("alert");
    expect(m.update).toHaveBeenCalledTimes(1);
  });
  it("resends and cancels a pending email change through Auth", async () => {
    m.state.user.new_email = "pending@example.test";
    render(<ProfilePage />);
    fireEvent.click(screen.getByRole("button", { name: "Resend confirmation" }));
    await waitFor(() =>
      expect(m.resend).toHaveBeenCalledWith({
        type: "email_change",
        email: "pending@example.test",
        options: { emailRedirectTo: "http://localhost:3000/profile" },
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Cancel change" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
    await waitFor(() =>
      expect(m.update).toHaveBeenCalledWith(
        { email: "old@example.test" },
        { emailRedirectTo: "http://localhost:3000/profile" },
      ),
    );
  });
  it("requires the current password and eight matching new characters", async () => {
    render(<ProfilePage />);
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "current" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "short" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    await screen.findByRole("alert");
    expect(m.login).not.toHaveBeenCalled();
  });
});
