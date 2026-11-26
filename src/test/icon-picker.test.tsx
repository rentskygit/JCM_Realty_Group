import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import IconPicker, { IconPicker as NamedIconPicker } from "@/components/IconPicker";
import { ALL_ICONS, PROPERTY_ICONS, bootstrapIconClass } from "@/lib/icon-picker";

afterEach(cleanup);

describe("IconPicker", () => {
  it("exports the same named and default component", () => {
    expect(IconPicker).toBe(NamedIconPicker);
  });
  it("offers all 162 requested icons by default, including all 42 property icons", () => {
    render(<IconPicker value="" onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button"));
    expect(within(screen.getByRole("dialog")).getAllByRole("button")).toHaveLength(162);
    expect(new Set(ALL_ICONS).size).toBe(162);
    expect(ALL_ICONS).toEqual(expect.arrayContaining([...PROPERTY_ICONS]));
    expect(ALL_ICONS).toContain("bi-trending-up");
    expect(bootstrapIconClass("bi-trending-up")).toBe("bi-graph-up-arrow");
  });
  it("limits property scope to the 42 specified icons", () => {
    render(<IconPicker value="bi-house" scope="property" onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button"));
    const panel = within(screen.getByRole("dialog"));
    expect(panel.getAllByRole("button")).toHaveLength(42);
    expect(panel.getByRole("button", { name: "flower2" })).toBeDefined();
    expect(panel.queryByRole("button", { name: "people" })).toBeNull();
  });
  it("filters case-insensitively and selects the exact class, closing the panel", () => {
    const change = vi.fn();
    function Controlled() {
      const [value, setValue] = useState("bi-house");
      return <IconPicker value={value} onChange={(icon) => { change(icon); setValue(icon); }} />;
    }
    render(<Controlled />);
    const trigger = screen.getByRole("button");
    fireEvent.click(trigger);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "KEY" } });
    expect(within(screen.getByRole("dialog")).getAllByRole("button")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "key fill" }));
    expect(change).toHaveBeenCalledExactlyOnceWith("bi-key-fill");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    fireEvent.click(trigger);
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "key fill" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(screen.getByRole("dialog")).getAllByRole("button")).toHaveLength(162);
  });
  it("closes on Escape and outside clicks without changing the selection", () => {
    const change = vi.fn();
    render(<IconPicker value="bi-house" onChange={change} />);
    const trigger = screen.getByRole("button");
    fireEvent.click(trigger);
    expect(document.activeElement).toBe(screen.getByRole("textbox"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(trigger);
    fireEvent.pointerDown(screen.getByRole("textbox"));
    expect(screen.getByRole("dialog")).toBeDefined();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(change).not.toHaveBeenCalled();
  });
  it("handles no matches without offering any selection", () => {
    render(<IconPicker value="" placeholder="Choose category icon" onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Choose category icon" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "not-an-icon" } });
    expect(screen.getByRole("status")).toBeDefined();
    expect(within(screen.getByRole("dialog")).queryAllByRole("button")).toHaveLength(0);
  });
});