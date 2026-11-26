import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { iconName, iconsForScope, bootstrapIconClass } from "@/lib/icon-picker";
import { cn } from "@/lib/utils";

export interface IconPickerProps {
  value: string;
  onChange: (icon: string) => void;
  scope?: "all" | "property";
  placeholder?: string;
  id?: string;
}

export function IconPicker({ value, onChange, scope = "all", placeholder = "Select an icon", id }: IconPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const panelId = useId();
  const icons = iconsForScope(scope).filter((icon) => icon.toLowerCase().includes(search.trim().toLowerCase()));

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={container} className="relative w-full min-w-0" onBlur={(event) => {
      if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <Button ref={trigger} id={id} type="button" variant="ghost" className="h-auto w-full justify-between gap-2 rounded-lg border border-field-border bg-background p-3 hover:border-copper hover:bg-surface hover:text-foreground"
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={() => { setSearch(""); setOpen(!open); }}>
        <span className="flex min-w-0 items-center gap-2">
          {value && <i aria-hidden="true" className={cn("bi shrink-0 text-lg", bootstrapIconClass(value))} />}
          <span className={cn("truncate", value ? "font-mono text-xs" : "text-sm text-muted-foreground")}>{value || placeholder}</span>
        </span>
        <ChevronDown aria-hidden="true" className="shrink-0 text-muted-foreground" />
      </Button>
      {open && (
        <div id={panelId} role="dialog" aria-label="Select an icon" className="absolute inset-x-0 top-full z-50 mt-2 flex max-h-[400px] flex-col rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg">
          <div className="relative mb-3 shrink-0">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input ref={input} aria-label="Search icons" placeholder="Search icons" value={search} className="pl-9" onChange={(event) => setSearch(event.target.value)} />
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain">
            {icons.length ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(42px,1fr))] justify-items-center gap-1">
                {icons.map((icon) => (
                  <Button key={icon} type="button" variant="ghost" size="icon" aria-label={iconName(icon)} aria-pressed={value === icon} title={iconName(icon)}
                    className={cn("size-[42px] shrink-0 border p-0 text-foreground hover:bg-surface hover:text-foreground", value === icon ? "border-copper bg-brand-blue/10" : "border-transparent")}
                    onClick={() => { onChange(icon); setOpen(false); trigger.current?.focus(); }}>
                    <i aria-hidden="true" className={cn("bi text-xl", bootstrapIconClass(icon))} />
                  </Button>
                ))}
              </div>
            ) : <p role="status" className="break-words py-6 text-center text-sm text-muted-foreground">No icons match {search}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export default IconPicker;