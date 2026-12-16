import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ChevronLeft, ChevronRight, GripVertical, ImagePlus, Star, Undo2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { resolveImageUrl } from "@/lib/properties";
import { validateImageBatch, type PropertyImage, type PendingImage } from "@/lib/property-images";
import { looksLikeImage, prepareImage } from "@/lib/image-convert";

export function PropertyImages({ existing, deleted, pending, order, disabled, progress, onDeleted, onPending, onOrder }: {
  existing: PropertyImage[]; deleted: string[]; pending: PendingImage[]; disabled: boolean;
  /** Orden elegido (ids de fotos existentes y de fotos nuevas); la primera es la portada */
  order: string[]; onOrder: (order: string[]) => void;
  progress: { current: number; total: number } | null;
  onDeleted: (ids: string[]) => void; onPending: (images: PendingImage[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [preparing, setPreparing] = useState(false);
  // Arrastrar para ordenar con el puntero (mouse, trackpad o dedo): no depende del "drag & drop"
  // nativo del navegador, que no funciona en iPhone y falla con algunos elementos.
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number; src: string } | null>(null);
  const press = useRef<{ key: string; id: number; x: number; y: number; src: string; started: boolean } | null>(null);
  const keyAt = (x: number, y: number) =>
    (document.elementFromPoint(x, y)?.closest("[data-photo-key]") as HTMLElement | null)?.dataset["photoKey"] ?? null;
  function onPointerDown(event: ReactPointerEvent<HTMLElement>, key: string, src: string) {
    if (disabled || event.button !== 0) return;
    // En pantallas táctiles se arrastra desde el número (así la página se puede desplazar tocando las fotos)
    const fromHandle = (event.target as HTMLElement).closest("[data-drag-handle]");
    if (event.pointerType === "touch" && !fromHandle) return;
    if ((event.target as HTMLElement).closest("button") && !fromHandle) return;
    press.current = { key, id: event.pointerId, x: event.clientX, y: event.clientY, src, started: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    const p = press.current;
    if (!p || p.id !== event.pointerId) return;
    if (!p.started && Math.hypot(event.clientX - p.x, event.clientY - p.y) < 6) return;
    if (!p.started) {
      p.started = true;
      setDragKey(p.key);
    }
    event.preventDefault();
    setGhost({ x: event.clientX, y: event.clientY, src: p.src });
    setOverKey(keyAt(event.clientX, event.clientY));
  }
  function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
    const p = press.current;
    if (!p || p.id !== event.pointerId) return;
    press.current = null;
    if (p.started) {
      const target = keyAt(event.clientX, event.clientY);
      const to = target ? items.findIndex((item) => item.key === target) : -1;
      if (to >= 0 && target !== p.key) move(p.key, to);
    }
    setDragKey(null);
    setOverKey(null);
    setGhost(null);
  }
  type Item = { key: string; kind: "existing"; image: PropertyImage } | { key: string; kind: "pending"; image: PendingImage };
  const items = useMemo<Item[]>(() => {
    const all = new Map<string, Item>([
      ...existing.map((image) => [image.id, { key: image.id, kind: "existing", image }] as [string, Item]),
      ...pending.map((image) => [image.id, { key: image.id, kind: "pending", image }] as [string, Item]),
    ]);
    const keys = [...order.filter((k) => all.has(k)), ...[...all.keys()].filter((k) => !order.includes(k))];
    return keys.map((k) => all.get(k)!);
  }, [existing, pending, order]);
  const coverKey = items.find((item) => !(item.kind === "existing" && deleted.includes(item.key)))?.key ?? null;
  function move(key: string, to: number) {
    const keys = items.map((item) => item.key).filter((k) => k !== key);
    keys.splice(Math.max(0, Math.min(to, keys.length)), 0, key);
    onOrder(keys);
  }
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
    {items.length > 0 && <>
      <p className="mt-4 text-xs text-muted-foreground">Drag the photos (on a phone, drag them by their number) or use the arrows to change the order. The first photo is the cover.</p>
      <ol className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3" aria-label="Property photos in order">
        {items.map((item, index) => {
          const marked = item.kind === "existing" && deleted.includes(item.key);
          const cover = item.key === coverKey;
          const src = item.kind === "existing" ? resolveImageUrl(item.image.image_path, "property-media") ?? "" : item.image.preview;
          const label = `photo ${index + 1}`;
          return <li key={item.key}
            data-photo-key={item.key}
            onPointerDown={(event) => onPointerDown(event, item.key, src)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className={`group relative aspect-square overflow-hidden rounded-lg border-2 bg-muted ${marked ? "border-destructive" : overKey === item.key && dragKey !== item.key ? "border-copper" : cover ? "border-primary" : "border-border"} ${dragKey === item.key ? "opacity-50" : ""} ${disabled ? "" : "cursor-grab select-none active:cursor-grabbing"}`}>
            <img src={src} alt={`Property ${label}`} draggable={false} className={`size-full object-cover ${marked ? "opacity-40" : ""}`} />
            <span data-drag-handle title="Drag to reorder" className="absolute left-2 top-2 flex touch-none items-center gap-1 rounded-md bg-background/90 px-1.5 py-1 text-xs font-medium"><GripVertical className="size-3.5" aria-hidden="true" />{index + 1}</span>
            {cover && <span className="absolute bottom-2 left-2 rounded-md bg-primary px-2 py-1 text-xs text-primary-foreground">Cover</span>}
            {!cover && item.kind === "pending" && <span className="absolute bottom-2 left-2 rounded-md bg-background px-2 py-1 text-xs">New</span>}
            {marked && <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-sm font-semibold text-destructive">Marked for removal</span>}
            <Button type="button" size="icon" variant={marked ? "outline" : "destructive"} className="absolute right-2 top-2 size-7 rounded-full" disabled={disabled} title={marked ? "Keep image" : "Remove image"} aria-label={`${marked ? "Keep" : "Remove"} ${label}`} onClick={() => {
              if (item.kind === "pending") { URL.revokeObjectURL(item.image.preview); onPending(pending.filter((x) => x.id !== item.key)); return; }
              if (marked && count >= 25) { toast.error("Max 25 images total"); return; }
              onDeleted(marked ? deleted.filter((id) => id !== item.key) : [...deleted, item.key]);
            }}>{marked ? <Undo2 className="size-4" /> : <X className="size-4" />}</Button>
            {!marked && <div className="absolute inset-x-1 bottom-1 flex justify-end gap-1">
              <Button type="button" size="icon" variant="secondary" className="size-7" disabled={disabled || index === 0} aria-label={`Move ${label} left`} title="Move left" onClick={() => move(item.key, index - 1)}><ChevronLeft className="size-4" /></Button>
              {!cover && <Button type="button" size="icon" variant="secondary" className="size-7" disabled={disabled} aria-label={`Make ${label} the cover`} title="Make cover" onClick={() => move(item.key, 0)}><Star className="size-4" /></Button>}
              <Button type="button" size="icon" variant="secondary" className="size-7" disabled={disabled || index === items.length - 1} aria-label={`Move ${label} right`} title="Move right" onClick={() => move(item.key, index + 1)}><ChevronRight className="size-4" /></Button>
            </div>}
          </li>;
        })}
      </ol>
      {ghost && <img src={ghost.src} alt="" aria-hidden="true" className="pointer-events-none fixed z-50 size-24 -translate-x-1/2 -translate-y-1/2 rounded-lg border-2 border-copper object-cover opacity-90 shadow-lg" style={{ left: ghost.x, top: ghost.y }} />}
    </>}
    {progress && <div className="mt-4 space-y-2" role="status"><p className="text-sm">Uploading {progress.current} of {progress.total}</p><Progress value={progress.current / progress.total * 100} aria-label="Image upload progress" /></div>}
  </section>;
}