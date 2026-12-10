import { createServerFn } from "@tanstack/react-start";
import { requirePropertyAdmin } from "@/lib/admin.functions";
import { imageChangesSchema, imageSignatureMatches, imageFileSchema, propertyMediaPathAllowed, type ImageChanges } from "@/lib/property-images";
import { storageObjectPath } from "@/lib/admin-properties";

export const applyPropertyImages = createServerFn({ method: "POST" }).middleware([requirePropertyAdmin])
  .inputValidator((input: ImageChanges) => imageChangesSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { companyScope, assertPropertyInScope, auditPlatform } = await import("@/lib/company-scope.server");
    const scope = await companyScope(context.userId);
    // A public (active) listing of another company is readable, so ownership is checked explicitly.
    const companyId = await assertPropertyInScope(scope, data.propertyId);
    for (const upload of data.uploads) {
      if (!propertyMediaPathAllowed(upload.path, companyId, data.propertyId)) throw new Error("The uploaded file is not a valid image.");
      const result = await context.supabase.storage.from("property-media").download(upload.path);
      if (result.error || !result.data) throw new Error("Couldn't verify an uploaded image. Please try again.");
      const blob = result.data;
      imageFileSchema.parse({ type: blob.type, size: blob.size });
      if (blob.size !== upload.size || blob.type !== upload.type || !imageSignatureMatches(new Uint8Array(await blob.slice(0, 12).arrayBuffer()), upload.type)) throw new Error("The uploaded file is not a valid image.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("apply_property_images", { p_property_id: data.propertyId, p_delete_ids: [...new Set(data.deleteIds)], p_paths: data.uploads.map((image) => image.path) });
    if (result.error) throw new Error(result.error.message.includes("Max 25") ? "Max 25 images total" : "Couldn't save image changes. Reload the form and try again.");
    await auditPlatform(scope, context.userId, companyId, "property.images", "property", data.propertyId, { added: data.uploads.length, removed: data.deleteIds.length });
    const origin = process.env["SUPABASE_URL"];
    if (!origin) return { cleanupFailed: result.data.length > 0 };
    const removable = new Set(result.data.flatMap((path) => { const resolved = storageObjectPath(path, origin); return resolved ? [resolved] : []; }));
    if (!removable.size) return { cleanupFailed: false };
    // Include all listings, even inactive ones, and page beyond the API row limit.
    for (let offset = 0; ; offset += 1000) {
      const references = await supabaseAdmin.from("property_images").select("image_path").order("id").range(offset, offset + 999);
      if (references.error) return { cleanupFailed: true };
      for (const row of references.data) { const path = storageObjectPath(row.image_path, origin); if (path) removable.delete(path); }
      if (references.data.length < 1000) break;
    }
    if (!removable.size) return { cleanupFailed: false };
    const cleanup = await context.supabase.storage.from("property-media").remove([...removable]);
    return { cleanupFailed: Boolean(cleanup.error) };
  });