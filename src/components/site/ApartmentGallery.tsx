import { useState } from "react";
import { ChevronLeft, ChevronRight, ImageIcon, X } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/button";
import { nextImage } from "@/lib/apartment-detail";

export function ApartmentGallery({ images, address }: { images: { id: string; url: string }[]; address: string }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const current = images[index] ?? images[0];
  const move = (direction: number) => setIndex((value) => nextImage(value, direction, images.length));
  const show = (position: number) => { setIndex(position); setOpen(true); };
  if (!current) return <div className="flex aspect-[4/3] items-center justify-center rounded-lg bg-surface text-muted-foreground"><div className="text-center"><ImageIcon className="mx-auto mb-3 size-8" /><p className="text-sm">Photos unavailable</p></div></div>;
  return <>
    <Button variant="ghost" className="relative block aspect-[4/3] h-auto w-full overflow-hidden rounded-lg p-0" onClick={() => show(index)} aria-label="Open apartment photos">
      <img src={current.url} alt={address} className="h-full w-full object-cover" />
    </Button>
    {images.length > 1 && <div className="mt-3 grid grid-cols-5 gap-2">
      {images.slice(0, 5).map((image, position) => <Button key={image.id} variant="ghost" className="relative aspect-[4/3] h-auto overflow-hidden rounded-md p-0" onClick={() => show(position)} aria-label={`Open photo ${position + 1}`}>
        <img src={image.url} alt={`${address}, photo ${position + 1}`} loading="lazy" className="h-full w-full object-cover" />
        {position === 4 && images.length > 5 && <span className="absolute inset-0 flex items-center justify-center bg-lightbox text-xs font-semibold text-lightbox-foreground sm:text-sm">+{images.length - 5} more</span>}
      </Button>)}
    </div>}
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-lightbox" />
        <DialogPrimitive.Content aria-describedby={undefined} className="fixed inset-0 z-50 flex items-center justify-center text-lightbox-foreground outline-none" onKeyDown={(event) => {
          if (event.key === "ArrowLeft") { event.preventDefault(); move(-1); }
          if (event.key === "ArrowRight") { event.preventDefault(); move(1); }
        }}>
          <DialogPrimitive.Title className="sr-only">Apartment photos — {address}</DialogPrimitive.Title>
          <img src={current.url} alt={`${address}, photo ${index + 1}`} className="max-h-[85vh] max-w-[90vw] object-contain" />
          <DialogPrimitive.Close asChild><Button variant="ghost" size="icon" className="absolute right-4 top-4 hover:bg-lightbox-foreground/15 hover:text-lightbox-foreground" aria-label="Close photos" title="Close photos"><X /></Button></DialogPrimitive.Close>
          {images.length > 1 && <>
            <Button variant="ghost" size="icon" className="absolute left-2 top-1/2 bg-lightbox hover:bg-lightbox-foreground/15 hover:text-lightbox-foreground sm:left-6" onClick={() => move(-1)} aria-label="Previous photo" title="Previous photo"><ChevronLeft /></Button>
            <Button variant="ghost" size="icon" className="absolute right-2 top-1/2 bg-lightbox hover:bg-lightbox-foreground/15 hover:text-lightbox-foreground sm:right-6" onClick={() => move(1)} aria-label="Next photo" title="Next photo"><ChevronRight /></Button>
          </>}
          <p className="absolute bottom-3 left-1/2 -translate-x-1/2 text-sm" aria-live="polite">{index + 1} / {images.length}</p>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  </>;
}