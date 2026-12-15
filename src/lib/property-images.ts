import { z } from "zod";

export const MAX_PROPERTY_IMAGES = 25;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export type PropertyImage = { id: string; image_path: string; is_primary: boolean | null; sort_order: number | null };
export type PendingImage = { id: string; file: File; preview: string };
export const imageFileSchema = z.object({ type: z.enum(IMAGE_TYPES, { error: "Use JPG, PNG, WEBP or GIF images" }), size: z.number().int().positive("The image is empty").max(MAX_IMAGE_BYTES, "Max 5MB per image") });
export function validateImageBatch(files: Pick<File, "type" | "size">[], existing: number, deleted: number, pending: number) {
  for (const file of files) imageFileSchema.parse(file);
  if (existing - deleted + pending + files.length > MAX_PROPERTY_IMAGES) throw new Error("Max 25 images total");
}
export function imageExtension(type: string) {
  switch (type) { case "image/jpeg": return "jpg"; case "image/png": return "png"; case "image/webp": return "webp"; case "image/gif": return "gif"; default: throw new Error("Unsupported image type"); }
}
export function imageSignatureMatches(bytes: Uint8Array, type: string) {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  switch (type) {
    case "image/jpeg": return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    case "image/png": return [137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n);
    case "image/gif": return ["GIF87a", "GIF89a"].includes(ascii(0, 6));
    case "image/webp": return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    default: return false;
  }
}
export const imageChangesSchema = z.object({
  propertyId: z.string().uuid(), deleteIds: z.array(z.string().uuid()).max(MAX_PROPERTY_IMAGES),
  uploads: z.array(z.object({ path: z.string().max(150), type: z.enum(IMAGE_TYPES), size: z.number().int().positive().max(MAX_IMAGE_BYTES) })).max(MAX_PROPERTY_IMAGES),
}).superRefine((data, ctx) => {
  for (const image of data.uploads) {
    // "<compañía>/<propiedad>/<archivo>" (actual) o "<propiedad>/<archivo>" (fotos antiguas).
    // Que la compañía sea la correcta lo verifica el servidor con propertyMediaPathAllowed.
    const id = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
    const pattern = new RegExp(`^(?:${id}/)?${data.propertyId}/${id}\\.${imageExtension(image.type)}$`);
    if (!pattern.test(image.path)) ctx.addIssue({ code: "custom", path: ["uploads"], message: "Invalid image path" });
  }
});
export type ImageChanges = z.infer<typeof imageChangesSchema>;
// Photos live under "<company>/<property>/<file>" (older ones under "<property>/<file>").
export function propertyMediaPath(companyId: string, propertyId: string, fileName: string) {
  return `${companyId}/${propertyId}/${fileName}`;
}
export function propertyMediaPathAllowed(path: string, companyId: string, propertyId: string) {
  if (path.includes("..") || path.startsWith("/")) return false;
  const parts = path.split("/");
  return (
    (parts.length === 3 && parts[0] === companyId && parts[1] === propertyId && Boolean(parts[2])) ||
    (parts.length === 2 && parts[0] === propertyId && Boolean(parts[1]))
  );
}
