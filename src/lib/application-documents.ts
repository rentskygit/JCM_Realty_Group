// Documentos de la Application: reglas compartidas por el formulario y el servidor.

export const DOCUMENTS_BUCKET = "application-documents";
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10 MB
export const DOCUMENT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
] as const;
export const DOCUMENT_ACCEPT =
  ".jpg,.jpeg,.png,.webp,.heic,.heif,.pdf," + DOCUMENT_MIME_TYPES.join(",");

export const DOCUMENT_CATEGORIES = ["ssn_front", "ssn_back", "pay_stub", "credit_report"] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const DOCUMENT_RULES: Record<
  DocumentCategory,
  { label: string; max: number; imagesOnly: boolean }
> = {
  ssn_front: { label: "Social Security card — front", max: 1, imagesOnly: false },
  ssn_back: { label: "Social Security card — back", max: 1, imagesOnly: false },
  pay_stub: { label: "Pay stubs (last 2 months)", max: 10, imagesOnly: false },
  credit_report: { label: "Credit report", max: 5, imagesOnly: false },
};

// Algunos navegadores (iPhone con HEIC) no informan el tipo: lo deducimos por la extensión.
const BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
  pdf: "application/pdf",
};

export function documentMime(fileName: string, declared: string) {
  if ((DOCUMENT_MIME_TYPES as readonly string[]).includes(declared)) return declared;
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return BY_EXTENSION[ext] ?? null;
}

export function documentProblem(file: { name: string; type: string; size: number }) {
  if (!documentMime(file.name, file.type))
    return `"${file.name}" isn't a supported file. Upload a photo (JPG, PNG, HEIC) or a PDF.`;
  if (file.size <= 0) return `"${file.name}" is empty.`;
  if (file.size > MAX_DOCUMENT_BYTES) return `"${file.name}" is larger than 10 MB.`;
  return null;
}

export function safeFileName(name: string) {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.\- ]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(-120);
  return cleaned || "document";
}

export function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export type ApplicationDocument = {
  id: string;
  user_id: string;
  category: DocumentCategory;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  sort_order: number;
  created_at: string;
  url: string | null;
};
