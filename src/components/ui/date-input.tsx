// Selector de fecha único para toda la plataforma: mismo botón, mismo calendario, mismos atajos.
// Trabaja con texto "yyyy-MM-dd" (igual que los <input type="date"> que reemplaza).
import * as React from "react";
import { format, parseISO } from "date-fns";
import { CalendarDays, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const toISO = (d: Date) => format(d, "yyyy-MM-dd");
const parse = (v: string | undefined | null) => {
  if (!v) return undefined;
  const d = parseISO(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
};

export type DateInputProps = {
  id?: string;
  value: string | undefined | null;
  onChange: (value: string) => void;
  /** Fecha mínima / máxima permitida ("yyyy-MM-dd") */
  min?: string | undefined;
  max?: string | undefined;
  /** Días no disponibles (además de min/max) */
  isDisabled?: (iso: string) => boolean;
  placeholder?: string;
  disabled?: boolean;
  /** Muestra la "x" para borrar la fecha (por defecto en filtros opcionales) */
  clearable?: boolean;
  className?: string;
  invalid?: boolean;
  required?: boolean;
  "aria-label"?: string;
  "aria-describedby"?: string | undefined;
  onBlur?: () => void;
  buttonRef?: React.Ref<HTMLButtonElement>;
};

export function DateInput({
  id,
  value,
  onChange,
  min,
  max,
  isDisabled,
  placeholder = "Select a date",
  disabled,
  clearable = false,
  className,
  invalid,
  required,
  onBlur,
  buttonRef,
  ...aria
}: DateInputProps) {
  const [open, setOpen] = React.useState(false);
  const selected = parse(value);
  const minDate = parse(min);
  const maxDate = parse(max);
  const today = new Date();
  // Rango de años para los menús de mes/año (fechas de nacimiento hasta contratos futuros)
  const startMonth = minDate ?? new Date(today.getFullYear() - 100, 0, 1);
  const endMonth = maxDate ?? new Date(today.getFullYear() + 10, 11, 31);
  const blocked = (day: Date) => {
    const iso = toISO(day);
    return Boolean((min && iso < min) || (max && iso > max) || isDisabled?.(iso));
  };
  const todayBlocked = blocked(today);

  return (
    <Popover
      // "modal": así también funciona dentro de ventanas (Dialog), que si no bloquean el calendario
      modal
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) onBlur?.();
      }}
    >
      <div className={cn("relative w-full min-w-0", className)}>
        <PopoverTrigger asChild>
          <Button
            {...(id ? { id } : {})}
            {...(buttonRef ? { ref: buttonRef } : {})}
            type="button"
            variant="outline"
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-required={required || undefined}
            aria-label={aria["aria-label"]}
            aria-describedby={aria["aria-describedby"]}
            className={cn(
              "h-full min-h-10 w-full justify-start gap-2 px-3 text-left font-normal",
              !selected && "text-muted-foreground",
              clearable && selected && "pr-9",
              invalid && "border-destructive",
            )}
          >
            <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate">
              {selected ? format(selected, "MMM d, yyyy") : placeholder}
            </span>
          </Button>
        </PopoverTrigger>
        {clearable && selected && !disabled && (
          <button
            type="button"
            aria-label="Clear date"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={() => onChange("")}
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      <PopoverContent align="start" className="w-auto overflow-hidden rounded-xl p-0 shadow-lg">
        <Calendar
          mode="single"
          captionLayout="dropdown"
          startMonth={startMonth}
          endMonth={endMonth}
          {...(selected ? { selected } : {})}
          defaultMonth={selected ?? (todayBlocked && minDate ? minDate : today)}
          disabled={blocked}
          onSelect={(day) => {
            onChange(day ? toISO(day) : "");
            setOpen(false);
          }}
          autoFocus
          className="p-3 [--cell-size:2.25rem]"
        />
        <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={todayBlocked}
            onClick={() => {
              onChange(toISO(today));
              setOpen(false);
            }}
          >
            Today
          </Button>
          {clearable && selected && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              Clear
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
