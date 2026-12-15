import { useRef, useState } from "react";
import { ImagePlus, X, Undo2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { resolveImageUrl } from "@/lib/properties";
import { validateImageBatch, type PropertyImage, type PendingImage } from "@/lib/property-images";
import { looksLikeImage, prepareImage } from "@/lib/image-convert";

export function PropertyImages({ existing, deleted, pending, disabled, progress, onDeleted, onPending }: {
  existing: PropertyImage[]; deleted: string[]; pending: PendingImage[]; disabled: boolean;
  progress: { current: number; total: number } | null;
  onDeleted: (ids: string[]) => void; onPending: (images: PendingImage[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const count = existing.length - deleted.length + pending.length;
  // Acepta cualquier imagen: las que no son JPG/PNG/WEBP/GIF o pesan más de 5 MB se convierten a JPG.
  async function add(selected: File[]) {
    if (disabled || preparing || !selected.length) return;
    const notImages = selected.filter((file) => !looksLikeImage(file));
    const files = selected.filter(looksLikeImage);
    if (notImages.length) toast.error(`${notImages.map((f) => f.name).join(", ")} ${notImages.length === 1 ? "is" : "are"} not an image.`);
    if (!files.length) return;
    if (existing.length - deleted.length + pending.length + files.length > 25) { toast.error("Max 25 images total"); return; }
    setPreparing(true);
    const ready: File[] = [];
    const failed: string[] = [];
    try {
      for (const file of files) {
        try { ready.push(await prepareImage(file)); } catch { failed.push(file.name); }
      }
    } finally { setPreparing(false); }
    if (failed.length) toast.error(`Couldn't read ${failed.join(", ")} in this browser. Try another browser (Safari opens iPhone photos) or export it as JPG.`);
    if (!ready.length) return;
    try { validateImageBatch(ready, existing.length, deleted.length, pending.length); }
    catch (error) { toast.error(error instanceof Error && error.message === "Max 25 images total" ? error.message : "Couldn't prepare the images. Try again."); return; }
    onPending([...pending, ...ready.map((file) => ({ id: crypto.randomUUID(), file, preview: URL.createObjectURL(file) }))]);
  }
  return <section className="mb-6 rounded-lg border border-border bg-card p-4 sm:p-6">
    <h2 className="mb-4 flex items-center justify-between gap-3 border-b border-border pb-3 text-lg font-bold"><span className="flex items-center gap-3"><ImagePlus className="size-5 text-copper" />Images</span><span className="text-sm font-normal text-muted-foreground">{count} / 25</span></h2>
    <input ref={input} type="file" multiple accept="image/*,.heic,.heif,.avif,.tif,.tiff,.bmp" aria-label="Add property images" className="sr-only" disabled={disabled} onChange={(event) => { void add(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
    <div onDragOver={(event) => { event.preventDefault(); if (!disabled) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); void add(Array.from(event.dataTransfer.files)); }}>
      <Button type="button" variant="outline" disabled={disabled || preparing} onClick={() => input.current?.click()} className={`h-auto w-full flex-col gap-2 whitespace-normal border-2 border-dashed bg-background p-6 text-center hover:border-copper hover:bg-surface ${dragging ? "border-copper" : "border-input"}`}><Upload className="size-6 text-copper" /><span>{preparing ? "Preparing images…" : "Click to upload or drag & drop"}</span><span className="text-xs font-normal text-muted-foreground">Any image format (iPhone HEIC, JPG, PNG, WEBP, AVIF…) · large photos are resized automatically · up to 25 images</span></Button>
    </div>
    {(existing.length > 0 || pending.length > 0) && <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-3">
      {existing.map((image, index) => { const marked = deleted.includes(image.id); return <div key={image.id} className={`group relative aspect-square overflow-hidden rounded-lg border hover:border-copper ${marked ? "border-destructive" : "border-border"}`}><img src={resolveImageUrl(image.image_path, "property-media") ?? ""} alt={`Property photo ${index + 1}`} className={`size-full object-cover ${marked ? "opacity-40" : ""}`} />{image.is_primary && <span className="absolute bottom-2 left-2 rounded-md bg-primary px-2 py-1 text-xs text-primary-foreground">Primary</span>}{marked && <span className="absolute inset-x-0 top-1/2 text-center text-sm font-semibold text-destructive">Marked for removal</span>}<Button type="button" size="icon" variant={marked ? "outline" : "destructive"} className="absolute right-2 top-2 size-7 rounded-full" disabled={disabled} title={marked ? "Keep image" : "Remove image"} aria-label={`${marked ? "Keep" : "Remove"} existing photo ${index + 1}`} onClick={() => {
        if (marked && count >= 25) { toast.error("Max 25 images total"); return; }
        onDeleted(marked ? deleted.filter((id) => id !== image.id) : [...deleted, image.id]);
      }}>{marked ? <Undo2 className="size-4" /> : <X className="size-4" />}</Button></div>; })}
      {pending.map((image) => <div key={image.id} className="relative aspect-square overflow-hidden rounded-lg border border-border hover:border-copper"><img src={image.preview} alt={image.file.name} className="size-full object-cover" /><span className="absolute bottom-2 left-2 rounded-md bg-background px-2 py-1 text-xs">New</span><Button type="button" variant="destructive" size="icon" disabled={disabled} className="absolute right-2 top-2 size-7 rounded-full" title="Remove selected image" aria-label={`Remove ${image.file.name}`} onClick={() => { URL.revokeObjectURL(image.preview); onPending(pending.filter((item) => item.id !== image.id)); }}><X className="size-4" /></Button></div>)}
    </div>}
    {progress && <div className="mt-4 space-y-2" role="status"><p className="text-sm">Uploading {progress.current} of {progress.total}</p><Progress value={progress.current / progress.total * 100} aria-label="Image upload progress" /></div>}
  </section>;
}