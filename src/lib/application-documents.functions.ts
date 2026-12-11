import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  DOCUMENTS_BUCKET,
  DOCUMENT_CATEGORIES,
  DOCUMENT_RULES,
  MAX_DOCUMENT_BYTES,
  documentMime,
  safeFileName,
  type ApplicationDocument,
  type DocumentCategory,
} from "@/lib/application-documents";

// Todo el acceso a los archivos pasa por aquí: el bucket es privado y la tabla no
// permite escribir desde el navegador. Regla: cada usuario maneja sus propios archivos;
// los de otros clientes solo con el permiso "documents_all" (Admin, Manager, Super Admin).

type Ctx = { userId: string; supabase: SupabaseClient<Database> };

async function assertAccess(context: Ctx, ownerId: string) {
  if (ownerId === context.userId) return;
  const { data, error } = await context.supabase.rpc("has_module", {
    _uid: context.userId,
    _module: "documents_all",
  });
  if (error || data !== true)
    throw new Error("You don't have permission to access these documents.");
  // Documents are shared only with the companies the client belongs to.
  const { companyScope, clientInScope } = await import("@/lib/company-scope.server");
  const scope = await companyScope(context.userId);
  if (!(await clientInScope(scope, ownerId)))
    throw new Error("You don't have permission to access these documents.");
}

// El dueño de una propiedad ve (solo lectura) los documentos de los aplicantes que
// JCM le envió para esa propiedad.
async function ownerReviewAccess(context: Ctx, clientId: string) {
  if (clientId === context.userId) return false;
  const { data } = await context.supabase.rpc("has_module", {
    _uid: context.userId,
    _module: "owner_reviews",
  });
  if (data !== true) return false;
  const { companyScope } = await import("@/lib/company-scope.server");
  const scope = await companyScope(context.userId);
  if (!scope.companyId) return false;
  const db = await admin();
  const sent = await db
    .from("property_applications")
    .select("id")
    .eq("client_id", clientId)
    .eq("company_id", scope.companyId)
    .in("status", ["sent", "approved", "rejected"])
    .limit(1);
  return Boolean(sent.data?.length);
}

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "application/pdf": "pdf",
};
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const userInput = z.object({ userId: z.uuid() });
const category = z.enum(DOCUMENT_CATEGORIES);

async function listFor(userId: string): Promise<ApplicationDocument[]> {
  const db = await admin();
  const { data, error } = await db
    .from("application_documents")
    .select("id,user_id,category,file_name,mime_type,size_bytes,sort_order,created_at,storage_path")
    .eq("user_id", userId)
    .order("sort_order")
    .order("created_at");
  if (error) {
    // El detalle real queda en la Terminal / logs del servidor (nunca incluye claves).
    console.error("[documents] list failed:", error.code, error.message);
    if (
      error.code === "42P01" ||
      error.code === "PGRST205" ||
      /application_documents/.test(error.message)
    )
      throw new Error(
        "Documents aren't set up yet: run docs/sql/paso-13-documentos.sql in the Supabase SQL Editor.",
      );
    throw new Error("Couldn't load documents.");
  }
  const rows = data ?? [];
  // Enlaces temporales (10 minutos): sirven para ver o descargar, luego caducan.
  const signed = rows.length
    ? await db.storage.from(DOCUMENTS_BUCKET).createSignedUrls(
        rows.map((r) => r.storage_path),
        600,
      )
    : { data: [] };
  const urls = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]));
  return rows.map(({ storage_path, ...r }) => ({
    ...r,
    category: r.category as DocumentCategory,
    url: urls.get(storage_path) ?? null,
  }));
}

export const listApplicationDocuments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => userInput.parse(v))
  .handler(async ({ context, data }) => {
    if (!(await ownerReviewAccess(context, data.userId))) await assertAccess(context, data.userId);
    return listFor(data.userId);
  });

export const requestDocumentUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        userId: z.uuid(),
        category,
        fileName: z.string().min(1).max(255),
        mimeType: z.string().max(100),
        size: z.number().int().positive().max(MAX_DOCUMENT_BYTES),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAccess(context, data.userId);
    const mime = documentMime(data.fileName, data.mimeType);
    if (!mime) throw new Error("Upload a photo (JPG, PNG, HEIC) or a PDF.");
    const db = await admin();
    const rule = DOCUMENT_RULES[data.category];
    if (rule.max > 1) {
      const { count } = await db
        .from("application_documents")
        .select("id", { count: "exact", head: true })
        .eq("user_id", data.userId)
        .eq("category", data.category);
      if ((count ?? 0) >= rule.max)
        throw new Error(`You can upload up to ${rule.max} files here. Delete one to add another.`);
    }
    const path = `${data.userId}/${data.category}/${crypto.randomUUID()}.${EXT[mime]}`;
    const { data: signed, error } = await db.storage
      .from(DOCUMENTS_BUCKET)
      .createSignedUploadUrl(path);
    if (error || !signed) throw new Error("Couldn't prepare the upload. Please try again.");
    return { path: signed.path, token: signed.token, mimeType: mime };
  });

export const confirmDocumentUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        userId: z.uuid(),
        category,
        path: z.string().max(300),
        fileName: z.string().min(1).max(255),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAccess(context, data.userId);
    const pattern = new RegExp(
      `^${data.userId}/${data.category}/(${UUID})\\.(jpg|png|webp|heic|heif|pdf)$`,
    );
    const match = data.path.match(pattern);
    if (!match) throw new Error("Invalid upload.");
    const db = await admin();
    const bucket = db.storage.from(DOCUMENTS_BUCKET);
    // Verificamos el archivo que realmente quedó guardado (tamaño y tipo).
    const objectName = data.path.split("/").pop() ?? "";
    const { data: found } = await bucket.list(`${data.userId}/${data.category}`, {
      search: objectName,
      limit: 1,
    });
    const object = found?.find((o) => o.name === objectName);
    const meta = (object?.metadata ?? {}) as { size?: number; mimetype?: string };
    const size = Number(meta.size ?? 0);
    const mime = documentMime(data.fileName, String(meta.mimetype ?? ""));
    if (!object || !mime || size <= 0 || size > MAX_DOCUMENT_BYTES) {
      if (object) await bucket.remove([data.path]);
      throw new Error("The file couldn't be verified. Please upload it again.");
    }

    const rule = DOCUMENT_RULES[data.category];
    const { data: existing } = await db
      .from("application_documents")
      .select("id,storage_path,sort_order")
      .eq("user_id", data.userId)
      .eq("category", data.category);
    const current = existing ?? [];
    if (rule.max === 1 && current.length) {
      // Foto frontal / trasera: el archivo nuevo reemplaza al anterior.
      await bucket.remove(current.map((r) => r.storage_path));
      await db
        .from("application_documents")
        .delete()
        .in(
          "id",
          current.map((r) => r.id),
        );
    } else if (current.length >= rule.max) {
      await bucket.remove([data.path]);
      throw new Error(`You can upload up to ${rule.max} files here.`);
    }
    const sortOrder = rule.max === 1 ? 0 : Math.max(-1, ...current.map((r) => r.sort_order)) + 1;
    const { error } = await db.from("application_documents").insert({
      user_id: data.userId,
      category: data.category,
      storage_path: data.path,
      file_name: safeFileName(data.fileName),
      mime_type: mime,
      size_bytes: size,
      sort_order: sortOrder,
      uploaded_by: context.userId,
    });
    if (error) {
      await bucket.remove([data.path]);
      throw new Error("Couldn't save the document. Please try again.");
    }
    return listFor(data.userId);
  });

export const reorderApplicationDocuments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z.object({ userId: z.uuid(), category, ids: z.array(z.uuid()).max(20) }).parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAccess(context, data.userId);
    const db = await admin();
    const { data: rows } = await db
      .from("application_documents")
      .select("id")
      .eq("user_id", data.userId)
      .eq("category", data.category);
    const known = new Set((rows ?? []).map((r) => r.id));
    if (known.size !== data.ids.length || data.ids.some((id) => !known.has(id)))
      throw new Error("The list changed. Please refresh and try again.");
    for (const [index, id] of data.ids.entries())
      await db.from("application_documents").update({ sort_order: index }).eq("id", id);
    return listFor(data.userId);
  });

// Intercambia las fotos frontal y trasera del Social Security.
export const swapSocialSecuritySides = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => userInput.parse(v))
  .handler(async ({ context, data }) => {
    await assertAccess(context, data.userId);
    const db = await admin();
    const { data: rows } = await db
      .from("application_documents")
      .select("id,category")
      .eq("user_id", data.userId)
      .in("category", ["ssn_front", "ssn_back"]);
    for (const r of rows ?? [])
      await db
        .from("application_documents")
        .update({ category: r.category === "ssn_front" ? "ssn_back" : "ssn_front" })
        .eq("id", r.id);
    return listFor(data.userId);
  });

export const deleteApplicationDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ id: z.uuid() }).parse(v))
  .handler(async ({ context, data }) => {
    const db = await admin();
    const { data: row } = await db
      .from("application_documents")
      .select("id,user_id,storage_path")
      .eq("id", data.id)
      .maybeSingle();
    if (!row) throw new Error("Document not found.");
    await assertAccess(context, row.user_id);
    const removed = await db.storage.from(DOCUMENTS_BUCKET).remove([row.storage_path]);
    if (removed.error) throw new Error("Couldn't delete the file. Please try again.");
    await db.from("application_documents").delete().eq("id", row.id);
    return listFor(row.user_id);
  });
