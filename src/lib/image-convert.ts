// Convierte cualquier imagen a un formato que todos los navegadores muestran (JPG), y reduce las
// fotos muy grandes. Así se aceptan HEIC (iPhone), AVIF, BMP, TIFF, fotos de más de 5 MB, etc.
// JPG, PNG, WEBP y GIF de hasta 5 MB se suben tal cual (sin perder calidad).
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/property-images";

const KEEP = new Set<string>(IMAGE_TYPES);
const MAX_SIDE = 2560;
const BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  jfif: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  avif: "image/avif",
  bmp: "image/bmp",
  tif: "image/tiff",
  tiff: "image/tiff",
};

export function imageTypeOf(file: Pick<File, "type" | "name">) {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return (file.type || BY_EXTENSION[ext] || "").toLowerCase();
}

export function looksLikeImage(file: Pick<File, "type" | "name">) {
  const type = imageTypeOf(file);
  return type.startsWith("image/") && type !== "image/svg+xml";
}

type Heic2any = (o: { blob: Blob; toType: string; quality: number }) => Promise<Blob | Blob[]>;
let heicLoader: Promise<Heic2any> | null = null;
// Solo se descarga si hace falta: Chrome/Firefox no saben leer HEIC (Safari sí).
function loadHeic2any(): Promise<Heic2any> {
  const w = window as unknown as { heic2any?: Heic2any };
  if (w.heic2any) return Promise.resolve(w.heic2any);
  heicLoader ??= new Promise<Heic2any>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js";
    script.async = true;
    script.onload = () => (w.heic2any ? resolve(w.heic2any) : reject(new Error("HEIC converter")));
    script.onerror = () => reject(new Error("HEIC converter"));
    document.head.appendChild(script);
  }).catch((e: unknown) => {
    heicLoader = null;
    throw e;
  });
  return heicLoader;
}

async function decode(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    // Algunos navegadores leen con <img> formatos que createImageBitmap no acepta
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}

function toBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

export async function prepareImage(file: File): Promise<File> {
  const type = imageTypeOf(file);
  if (KEEP.has(type) && file.size > 0 && file.size <= MAX_IMAGE_BYTES && file.type === type)
    return file;

  let image: ImageBitmap | HTMLImageElement;
  try {
    image = await decode(file);
  } catch {
    if (!/hei[cf]/.test(type)) throw new Error("unreadable");
    const heic2any = await loadHeic2any();
    const converted = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.9 });
    image = await decode(Array.isArray(converted) ? converted[0]! : converted);
  }
  const width = "naturalWidth" in image ? image.naturalWidth : image.width;
  const height = "naturalHeight" in image ? image.naturalHeight : image.height;
  if (!width || !height) throw new Error("unreadable");

  let scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const name = `${file.name.replace(/\.[^.]+$/, "") || "photo"}.jpg`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("unreadable");
    ctx.fillStyle = "#ffffff"; // fondo blanco para imágenes con transparencia
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await toBlob(canvas, attempt < 3 ? 0.86 - attempt * 0.12 : 0.6);
    if (blob && blob.size <= MAX_IMAGE_BYTES) {
      if ("close" in image) image.close();
      return new File([blob], name, { type: "image/jpeg", lastModified: Date.now() });
    }
    if (attempt >= 2) scale *= 0.75;
  }
  throw new Error("too-large");
}
