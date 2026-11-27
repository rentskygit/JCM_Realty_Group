import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QualificationWizard } from "@/components/qualifications/QualificationWizard";
import {
  standardQualification as standard,
  voucherQualification as voucher,
} from "./qualification-fixtures";
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
async function next() {
  fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
}
describe("Qualification wizard answers and submission", () => {
  it("validates the current step and blocks forward navigation", async () => {
    const submit = vi.fn();
    render(<QualificationWizard userId="client" onSubmit={submit} />);
    await next();
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/What is your name/)).toHaveAttribute("aria-invalid", "true");
  });
  it("switches to the three voucher steps and excludes standard answers from submission", async () => {
    const submit = vi.fn().mockResolvedValue(undefined);
    render(
      <QualificationWizard
        userId="client"
        initialData={{ ...standard, ...voucher }}
        onSubmit={submit}
      />,
    );
    await next();
    expect(screen.getByLabelText(/Voucher Size/)).toBeInTheDocument();
    await next();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(submit).toHaveBeenCalledOnce());
    expect(submit.mock.calls[0]?.[0]).not.toHaveProperty("monthly_income");
    expect(localStorage.getItem("qual_draft_client_new")).toBeNull();
  });
  it("completes the six-step standard path and submits cleaned money", async () => {
    const submit = vi.fn().mockResolvedValue(undefined);
    render(<QualificationWizard userId="client" initialData={standard} onSubmit={submit} />);
    for (let i = 0; i < 5; i++) await next();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() =>
      expect(submit).toHaveBeenCalledWith(
        expect.objectContaining({ monthly_income: 4500, has_voucher: false }),
      ),
    );
  });
  it("merges the local draft with saved answers taking priority", async () => {
    localStorage.setItem(
      "qual_draft_client_q1",
      JSON.stringify({ name: "Draft", last_name: "Draft Last" }),
    );
    render(
      <QualificationWizard
        userId="client"
        qualificationId="q1"
        initialData={{ name: "Saved" }}
        onSubmit={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.getByLabelText(/What is your name/)).toHaveValue("Saved"));
    expect(screen.getByLabelText(/Last name/)).toHaveValue("Draft Last");
    fireEvent.change(screen.getByLabelText(/What is your name/), { target: { value: "Edited" } });
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem("qual_draft_client_q1") ?? "{}")["name"]).toBe(
        "Edited",
      ),
    );
  });
  it("retains the draft and answers when submission fails", async () => {
    const submit = vi.fn().mockRejectedValue(new Error("Save unavailable"));
    render(<QualificationWizard userId="client" initialData={voucher} onSubmit={submit} />);
    await next();
    await next();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await screen.findByRole("alert");
    expect(localStorage.getItem("qual_draft_client_new")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Submit" })).toBeEnabled();
  });
  it("cannot submit an overwrite until confirmation is supplied", async () => {
    const submit = vi.fn();
    render(
      <QualificationWizard userId="staff" initialData={voucher} onSubmit={submit} submitDisabled />,
    );
    await next();
    await next();
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
    fireEvent.submit(screen.getByRole("form", { name: "Rental qualification" }));
    expect(submit).not.toHaveBeenCalled();
  });
  it("returns to the first invalid page when a previous answer becomes invalid", async () => {
    const submit = vi.fn();
    const view = render(
      <QualificationWizard userId="client" initialData={voucher} onSubmit={submit} />,
    );
    await next();
    await next();
    view.rerender(
      <QualificationWizard
        userId="client"
        initialData={{ ...voucher, name: "" }}
        onSubmit={submit}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(screen.getByLabelText(/What is your name/)).toHaveAttribute("aria-invalid", "true");
    expect(submit).not.toHaveBeenCalled();
  });
  it("replaces a prefilled income without appending old digits", async () => {
    const submit = vi.fn().mockResolvedValue(undefined);
    render(<QualificationWizard userId="client" initialData={standard} onSubmit={submit} />);
    for (let i = 0; i < 3; i++) await next();
    const input = screen.getByLabelText(/total monthly household income/);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "1234.50" } });
    fireEvent.blur(input);
    await next();
    await next();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() =>
      expect(submit).toHaveBeenCalledWith(expect.objectContaining({ monthly_income: 1234.5 })),
    );
  });
});
