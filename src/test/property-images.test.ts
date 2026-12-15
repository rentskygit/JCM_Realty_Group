import { describe, expect, it } from "vitest";
import { MAX_IMAGE_BYTES, imageFileSchema, imageChangesSchema, imageSignatureMatches, imageExtension, validateImageBatch } from "@/lib/property-images";

const propertyId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const imageId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
describe("property image rules", () => {
  it.each(["image/jpeg", "image/png", "image/webp", "image/gif"])("accepts %s", (type) => {
    expect(imageFileSchema.safeParse({ type, size: 100 }).success).toBe(true);
  });
  it("rejects unsupported image formats", () => { expect(imageFileSchema.safeParse({ type: "image/svg+xml", size: 100 }).success).toBe(false); });
  it("allows 5MB but rejects one extra byte", () => {
    expect(imageFileSchema.safeParse({ type: "image/png", size: 5 * 1024 * 1024 }).success).toBe(true);
    expect(imageFileSchema.safeParse({ type: "image/png", size: MAX_IMAGE_BYTES + 1 }).success).toBe(false);
  });
  it("allows 25 total images but rejects 26", () => {
    expect(() => validateImageBatch([{ type: "image/png", size: 100 }], 24, 0, 0)).not.toThrow();
    expect(() => validateImageBatch([{ type: "image/png", size: 100 }], 25, 0, 0)).toThrow("Max 25 images total");
  });
  it("subtracts marked deletions and counts pending images", () => {
    expect(() => validateImageBatch([{ type: "image/png", size: 100 }], 25, 2, 1)).not.toThrow();
    expect(() => validateImageBatch([{ type: "image/png", size: 100 }], 25, 1, 1)).toThrow("Max 25 images total");
  });
  it("requires unique paths inside the correct property folder", () => {
    expect(imageChangesSchema.safeParse({ propertyId, deleteIds: [], uploads: [{ path: `${propertyId}/${imageId}.png`, type: "image/png", size: 100 }] }).success).toBe(true);
    expect(imageChangesSchema.safeParse({ propertyId, deleteIds: [], uploads: [{ path: `${imageId}/${imageId}.png`, type: "image/png", size: 100 }] }).success).toBe(false);
    // Ruta actual con la compañía delante
    expect(imageChangesSchema.safeParse({ propertyId, deleteIds: [], uploads: [{ path: `${imageId}/${propertyId}/${imageId}.png`, type: "image/png", size: 100 }] }).success).toBe(true);
    expect(imageChangesSchema.safeParse({ propertyId, deleteIds: [], uploads: [{ path: `${imageId}/${imageId}/${imageId}.png`, type: "image/png", size: 100 }] }).success).toBe(false);
    expect(imageChangesSchema.safeParse({ propertyId, deleteIds: [], uploads: [{ path: `x/${propertyId}/${imageId}.png`, type: "image/png", size: 100 }] }).success).toBe(false);
    expect(imageChangesSchema.safeParse({ propertyId, deleteIds: [], uploads: [{ path: `${propertyId}/../${imageId}.png`, type: "image/png", size: 100 }] }).success).toBe(false);
  });
  it("does not trust a claimed image MIME type without matching bytes", () => {
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(imageSignatureMatches(png, "image/png")).toBe(true);
    expect(imageSignatureMatches(png, "image/jpeg")).toBe(false);
    expect(imageSignatureMatches(new TextEncoder().encode("<script>"), "image/png")).toBe(false);
  });
  it("uses matching extensions for every supported format", () => {
    expect(imageExtension("image/jpeg")).toBe("jpg"); expect(imageExtension("image/png")).toBe("png");
    expect(imageExtension("image/webp")).toBe("webp"); expect(imageExtension("image/gif")).toBe("gif");
  });
});