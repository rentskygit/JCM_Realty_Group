import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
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
// Orden de las fotos: la primera es la portada (principal). Se guarda al guardar la propiedad.
const imageOrderSchema = z.object({
  propertyId: z.string().uuid(),
  order: z
    .array(
      z.union([
        z.object({ id: z.string().uuid() }),
        z.object({ path: z.string().min(1).max(150) }),
      ]),
    )
    .max(25),
});
export const setPropertyImageOrder = createServerFn({ method: "POST" })
  .middleware([requirePropertyAdmin])
  .inputValidator((input: unknown) => imageOrderSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { companyScope, assertPropertyInScope } = await import("@/lib/company-scope.server");
    const scope = await companyScope(context.userId);
    await assertPropertyInScope(scope, data.propertyId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const current = await supabaseAdmin
      .from("property_images")
      .select("id,image_path,sort_order")
      .eq("property_id", data.propertyId)
      .order("sort_order", { ascending: true, nullsFirst: false });
    if (current.error) throw new Error("Couldn't save the photo order.");
    const rows = current.data ?? [];
    const ordered: string[] = [];
    for (const item of data.order) {
      const row = rows.find((r) => ("id" in item ? r.id === item.id : r.image_path === item.path));
      if (row && !ordered.includes(row.id)) ordered.push(row.id);
    }
    // Las que no vinieron en la lista quedan al final, en su orden actual
    for (const row of rows) if (!ordered.includes(row.id)) ordered.push(row.id);
    for (const [index, id] of ordered.entries()) {
      const result = await supabaseAdmin
        .from("property_images")
        .update({ sort_order: index, is_primary: index === 0 })
        .eq("id", id)
        .eq("property_id", data.propertyId);
      if (result.error) throw new Error("Couldn't save the photo order.");
    }
    return { ok: true };
  });
