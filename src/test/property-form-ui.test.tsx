import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { propertyDefaults, propertyFormSchema } from "@/lib/property-form";

const mocks = vi.hoisted(() => ({ save: vi.fn(), images: vi.fn(), upload: vi.fn(), navigate: vi.fn(), queryData: { current: {} as unknown }, invalidate: vi.fn().mockResolvedValue(undefined) }));
const companyId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: ReactNode }) => <a href="/admin/properties">{children}</a>,
  useNavigate: () => mocks.navigate, useRouter: () => ({ invalidate: mocks.invalidate }),
}));
vi.mock("@tanstack/react-query", () => ({
  queryOptions: (options: unknown) => options,
  useSuspenseQuery: () => ({ data: mocks.queryData.current }),
  useQueryClient: () => ({ invalidateQueries: mocks.invalidate }),
}));
vi.mock("@/lib/property-form.functions", () => ({ savePropertyForm: mocks.save, getPropertyForm: vi.fn() }));
vi.mock("@/lib/property-activity.functions", () => ({ getPropertyRental: vi.fn(async () => null) }));
vi.mock("@/lib/property-images.functions", () => ({ applyPropertyImages: mocks.images }));
vi.mock("@/lib/property-image-upload", () => ({ uploadPropertyImages: mocks.upload }));
import { PropertyForm } from "@/components/admin/PropertyForm";

const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const amenity = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const utility = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const initial = propertyFormSchema.parse({ ...propertyDefaults, category_id: id, address: "10 Main Street", slug: "10-main-street", city: "Boston", zip_code: "02118", unit_type: "Apartment", square_feet: 900, rent: 2000, deposit: 2000, available_date: "2026-11-26", internal_restrictions: "Staff note", amenities: [amenity] });
const options = [{ id: amenity, name: "Elevator", group_name: "amenity", is_active: true }, { id: utility, name: "Water", group_name: "utility", is_active: true }];
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  mocks.queryData.current = { initial, images: [], categories: [{ id, name: "Apartment", is_active: true, company_id: companyId }], options, companyId, companies: [] };
  mocks.save.mockResolvedValue({ id, companyId });
  mocks.images.mockResolvedValue({ cleanupFailed: false });
  mocks.upload.mockResolvedValue([]);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:selected-image");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("property form interaction", () => {
  it("edits prefilling data and saves updated pricing and separate relation selections", async () => {
    render(<PropertyForm id={id} />);
    expect((screen.getByLabelText(/Address/) as HTMLInputElement).value).toBe("10 Main Street");
    expect((screen.getByLabelText("Internal restrictions") as HTMLTextAreaElement).value).toBe("Staff note");
    fireEvent.change(screen.getByLabelText(/Rent \(USD\)/), { target: { value: "2500" } });
    fireEvent.click(screen.getByLabelText("Elevator"));
    fireEvent.click(screen.getByLabelText("Water"));
    fireEvent.click(screen.getByRole("button", { name: "Save property" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith({ data: { id, values: { ...initial, rent: 2500, amenities: [], utilities: [utility] }, releaseRental: false, companyId } }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/admin/properties", search: {} }));
  });
  it("does not save an empty new property", async () => {
    mocks.queryData.current = { initial: null, images: [], categories: [{ id, name: "Apartment", is_active: true, company_id: companyId }], options, companyId, companies: [] };
    render(<PropertyForm id={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Save property" }));
    await screen.findByText("Address is required");
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("retains edits when saving fails without navigating away", async () => {
    mocks.save.mockRejectedValue(new Error("Save unavailable"));
    render(<PropertyForm id={id} />);
    fireEvent.change(screen.getByLabelText(/Address/), { target: { value: "12 Main Street" } });
    fireEvent.click(screen.getByRole("button", { name: "Save property" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("button", { name: "Save property" }).hasAttribute("disabled")).toBe(false));
    expect((screen.getByLabelText(/Address/) as HTMLInputElement).value).toBe("12 Main Street");
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
  it("saves a new property before uploading images to its identifier", async () => {
    mocks.queryData.current = { initial, images: [], categories: [{ id, name: "Apartment", is_active: true, company_id: companyId }], options, companyId, companies: [] };
    render(<PropertyForm id={null} />);
    fireEvent.change(screen.getByLabelText("Add property images"), { target: { files: [new File(["png"], "photo.png", { type: "image/png" })] } });
    fireEvent.click(screen.getByRole("button", { name: "Save property" }));
    await waitFor(() => expect(mocks.images).toHaveBeenCalledWith({ data: { propertyId: id, deleteIds: [], uploads: [] } }));
    expect(mocks.save.mock.calls[0]?.[0].data.id).toBeNull();
    expect(mocks.upload.mock.calls[0]?.[0]).toBe(companyId);
    expect(mocks.upload.mock.calls[0]?.[1]).toBe(id);
    expect(mocks.save.mock.invocationCallOrder[0]).toBeLessThan(mocks.upload.mock.invocationCallOrder[0] ?? 0);
  });
  it("retries image finalization without uploading twice or creating a duplicate property", async () => {
    const uploads = [{ path: `${id}/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.png`, type: "image/png", size: 3 }];
    mocks.upload.mockResolvedValue(uploads);
    mocks.images.mockRejectedValueOnce(new Error("Connection lost")).mockResolvedValueOnce({ cleanupFailed: false });
    render(<PropertyForm id={null} />);
    fireEvent.change(screen.getByLabelText("Add property images"), { target: { files: [new File(["png"], "retry.png", { type: "image/png" })] } });
    fireEvent.click(screen.getByRole("button", { name: "Save property" }));
    await waitFor(() => expect(mocks.images).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save property" }).hasAttribute("disabled")).toBe(false));
    expect(mocks.navigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save property" }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalled());
    expect(mocks.upload).toHaveBeenCalledTimes(1);
    expect(mocks.save.mock.calls[1]?.[0].data.id).toBe(id);
    expect(mocks.images.mock.calls[1]?.[0].data.uploads).toEqual(uploads);
  });
});