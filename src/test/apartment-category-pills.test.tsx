import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CategoryPills } from "@/routes/apartments.index";

afterEach(cleanup);

describe("apartment category pills", () => {
  it("shows each category icon next to its name and count", () => {
    const categories = [
      { id: "a", name: "Studio", icon: "bi-key-fill" },
      { id: "b", name: "Lofts", icon: null },
      { id: "c", name: "Trending", icon: "bi-trending-up" },
    ];
    const counts = new Map([["a", 3]]);
    const select = vi.fn();
    render(<CategoryPills categories={categories} counts={counts} total={5} active={null} onSelect={select} />);

    const studio = screen.getByRole("button", { name: "Studio (3)" });
    expect(studio.querySelector("i.bi.bi-key-fill")).not.toBeNull();
    expect(screen.getByRole("button", { name: "All (5)" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Lofts (0)" }).querySelector("i.bi.bi-house")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Trending (0)" }).querySelector("i.bi.bi-graph-up-arrow")).not.toBeNull();

    fireEvent.click(studio);
    expect(select).toHaveBeenCalledExactlyOnceWith("a");
  });
});
