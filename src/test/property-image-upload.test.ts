import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ upload: vi.fn(), remove: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { storage: { from: () => ({ upload: mocks.upload, remove: mocks.remove }) } } }));
import { uploadPropertyImages } from "@/lib/property-image-upload";

const propertyId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const companyId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const file = (name: string) => ({ id: name, file: new File(["png"], name, { type: "image/png" }), preview: `blob:${name}` });
beforeEach(() => { vi.clearAllMocks(); mocks.upload.mockResolvedValue({ error: null }); mocks.remove.mockResolvedValue({ error: null }); });
describe("image upload flow", () => {
  it("uses unique paths under the company and the saved property and reports each upload", async () => {
    const progress = vi.fn();
    const uploads = await uploadPropertyImages(companyId, propertyId, [file("one.png"), file("two.png")], progress);
    expect(uploads).toHaveLength(2);
    for (const image of uploads) expect(image.path).toMatch(new RegExp(`^${companyId}/${propertyId}/[0-9a-f-]{36}\\.png$`));
    expect(uploads[0]?.path).not.toBe(uploads[1]?.path);
    expect(progress).toHaveBeenNthCalledWith(1, 1, 2); expect(progress).toHaveBeenNthCalledWith(2, 2, 2);
    expect(mocks.upload.mock.calls[0]?.[2]).toEqual({ contentType: "image/png", upsert: false });
  });
  it("cleans up successful uncommitted uploads when a later upload fails", async () => {
    mocks.upload.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: new Error("Upload failed") });
    await expect(uploadPropertyImages(companyId, propertyId, [file("one.png"), file("two.png")], vi.fn())).rejects.toThrow("Couldn't upload an image");
    const successfulPath = mocks.upload.mock.calls[0]?.[0];
    expect(mocks.remove).toHaveBeenCalledWith([successfulPath]);
  });
  it("reports failed cleanup instead of silently discarding it", async () => {
    mocks.upload.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: new Error("Upload failed") });
    mocks.remove.mockResolvedValue({ error: new Error("Cleanup failed") });
    await expect(uploadPropertyImages(companyId, propertyId, [file("one.png"), file("two.png")], vi.fn())).rejects.toThrow("unused files could not be removed");
  });
});