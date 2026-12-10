import { supabase } from "@/integrations/supabase/client";
import { imageExtension, imageFileSchema, propertyMediaPath, type PendingImage, type ImageChanges } from "@/lib/property-images";

export async function uploadPropertyImages(companyId: string, propertyId: string, files: PendingImage[], onProgress: (current: number, total: number) => void) {
  const uploads: ImageChanges["uploads"] = [];
  try {
    for (const [index, image] of files.entries()) {
      imageFileSchema.parse(image.file);
      onProgress(index + 1, files.length);
      const path = propertyMediaPath(companyId, propertyId, `${crypto.randomUUID()}.${imageExtension(image.file.type)}`);
      const result = await supabase.storage.from("property-media").upload(path, image.file, { contentType: image.file.type, upsert: false });
      if (result.error) throw new Error("Couldn't upload an image. Your selected files are still available to retry.");
      uploads.push({ path, type: image.file.type as ImageChanges["uploads"][number]["type"], size: image.file.size });
    }
    return uploads;
  } catch (error) {
    if (uploads.length) {
      const cleanup = await supabase.storage.from("property-media").remove(uploads.map((image) => image.path));
      if (cleanup.error) throw new Error("Upload failed; some unused files could not be removed. Your selections are kept.");
    }
    throw error;
  }
}