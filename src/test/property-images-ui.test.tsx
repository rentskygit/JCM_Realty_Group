import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { PropertyImages } from "@/components/admin/PropertyImages";
import type { PendingImage, PropertyImage } from "@/lib/property-images";

vi.mock("@/lib/properties", () => ({ resolveImageUrl: (path: string) => `https://example.test/${path}` }));
const errorToast = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: errorToast } }));
function Harness({ count = 1 }: { count?: number }) {
  const [pending, setPending] = useState<PendingImage[]>([]);
  const [deleted, setDeleted] = useState<string[]>([]);
  const existing: PropertyImage[] = Array.from({ length: count }, (_, i) => ({ id: `${i}`, image_path: `photo-${i}.jpg`, is_primary: i === 0, sort_order: i }));
  return <PropertyImages existing={existing} deleted={deleted} pending={pending} onPending={setPending} onDeleted={setDeleted} disabled={false} progress={null} />;
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test-image");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe("property image selection", () => {
  it("adds and removes selected files without deleting saved photos", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Add property images"), { target: { files: [new File(["image"], "new.png", { type: "image/png" })] } });
    expect(screen.getByAltText("new.png")).toBeDefined();
    expect(screen.getByText("2 / 25")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Remove new.png" }));
    expect(screen.queryByAltText("new.png")).toBeNull();
    expect(screen.getByAltText("Property photo 1")).toBeDefined();
  });
  it("supports drag and drop selection", () => {
    render(<Harness />);
    fireEvent.drop(screen.getByRole("button", { name: /Click to upload/ }), { dataTransfer: { files: [new File(["image"], "drop.webp", { type: "image/webp" })] } });
    expect(screen.getByAltText("drop.webp")).toBeDefined();
  });
  it("allows replacing a marked image at the limit but prevents undo above 25", () => {
    render(<Harness count={25} />);
    const file = new File(["image"], "replacement.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Add property images"), { target: { files: [file] } });
    expect(errorToast).toHaveBeenCalledWith("Max 25 images total");
    fireEvent.click(screen.getByRole("button", { name: "Remove existing photo 1" }));
    fireEvent.change(screen.getByLabelText("Add property images"), { target: { files: [file] } });
    expect(screen.getByAltText("replacement.jpg")).toBeDefined();
    expect(screen.getByText("25 / 25")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Keep existing photo 1" }));
    expect(screen.getByRole("button", { name: "Keep existing photo 1" })).toBeDefined();
  });
});