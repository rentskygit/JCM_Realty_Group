import { useState } from "react";
import PhoneInput from "react-phone-number-input";
import { format, parseISO } from "date-fns";
import { CalendarDays, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { filteredOptions, type FieldDef, type QualData } from "@/lib/forms/qualification-schema";
import { localToday } from "@/lib/qualification-validation";
function MoneyInput({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string;
  value: unknown;
  onChange: (v: unknown) => void;
  invalid: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");
  const amount = Number(value);
  const formatted =
    value === "" || value == null
      ? ""
      : Number.isFinite(amount)
        ? amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : String(value);
  return (
    <div className="relative">
      <span className="absolute left-3 top-3 text-muted-foreground">$</span>
      <Input
        id={id}
        className="h-12 pl-8"
        inputMode="decimal"
        aria-invalid={invalid}
        aria-describedby={`${id}-hint`}
        value={focused ? draft : formatted}
        onFocus={() => {
          setDraft(formatted);
          setFocused(true);
        }}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const v = e.target.value.replace(/,/g, "");
          if (/^\d*\.?\d{0,2}$/.test(v)) {
            setDraft(e.target.value);
            onChange(v);
          }
        }}
      />
    </div>
  );
}
function DateField({
  id,
  value,
  minToday,
  onChange,
  invalid,
}: {
  id: string;
  value: unknown;
  minToday: boolean;
  onChange: (v: unknown) => void;
  invalid: boolean;
}) {
  const [open, setOpen] = useState(false);
  const date = typeof value === "string" && value ? parseISO(value) : undefined;
  const valid = date && !Number.isNaN(date.getTime()) ? date : undefined;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          aria-invalid={invalid}
          aria-describedby={`${id}-hint`}
          className="h-12 w-full justify-between font-normal"
        >
          <span>{valid ? format(valid, "MM/dd/yyyy") : "MM/DD/YYYY"}</span>
          <CalendarDays className="size-4 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          {...(valid ? { selected: valid, defaultMonth: valid } : {})}
          disabled={minToday ? { before: parseISO(localToday()) } : undefined}
          onSelect={(d) => {
            onChange(d ? localToday(d) : "");
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
export function QualificationField({
  fieldKey,
  field,
  data,
  error,
  onChange,
}: {
  fieldKey: string;
  field: FieldDef;
  data: QualData;
  error: string | undefined;
  onChange: (v: unknown) => void;
}) {
  const id = `qual-${fieldKey}`;
  const value = data[fieldKey];
  const options = filteredOptions(fieldKey, field, data);
  const selected = Array.isArray(value) ? value.map(String) : [];
  const text = typeof value === "string" || typeof value === "number" ? String(value) : "";
  let control;
  if (field.type === "checkbox")
    return (
      <div className="rounded-lg border border-field-border bg-surface p-4">
        <div className="flex items-start gap-3">
          <Checkbox
            id={id}
            checked={value === true || value === "true"}
            onCheckedChange={(v) => onChange(v === true)}
          />
          <div className="space-y-1">
            <Label htmlFor={id} className="leading-5">
              {field.label}
            </Label>
            {field.help && <p className="text-sm text-muted-foreground">{field.help}</p>}
          </div>
        </div>
      </div>
    );
  if (field.type === "phone")
    control = (
      <PhoneInput
        id={id}
        defaultCountry="US"
        value={text}
        onChange={(v) => onChange(v ?? "")}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-hint`}
      />
    );
  else if (field.type === "textarea")
    control = (
      <Textarea
        id={id}
        rows={field.rows ?? 3}
        maxLength={5000}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-hint`}
      />
    );
  else if (field.type === "select")
    control = (
      <Select value={options.includes(text) ? text : ""} onValueChange={onChange}>
        <SelectTrigger
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-hint`}
          className="h-auto min-h-12 whitespace-normal [&>span]:line-clamp-none [&>span]:text-left"
        >
          <SelectValue placeholder="Select an option" />
        </SelectTrigger>
        <SelectContent className="max-w-[min(36rem,calc(100vw-2rem))]">
          {options.map((o) => (
            <SelectItem key={o} value={o} className="whitespace-normal break-words">
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  else if (field.type === "multiselect")
    control = (
      <Popover>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            aria-invalid={Boolean(error)}
            aria-describedby={`${id}-hint`}
            className="h-auto min-h-12 w-full justify-between whitespace-normal text-left font-normal"
          >
            <span className="min-w-0">
              {selected.length
                ? selected.length <= 2
                  ? selected.join(", ")
                  : `${selected.length} selected`
                : "Select options"}
            </span>
            <ChevronDown className="shrink-0" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[min(24rem,calc(100vw-2rem))] p-2">
          <div className="max-h-72 overflow-y-auto">
            {options.map((o, i) => (
              <Label
                key={o}
                htmlFor={`${id}-${i}`}
                className="flex cursor-pointer items-start gap-3 rounded-md p-3 hover:bg-muted"
              >
                <Checkbox
                  id={`${id}-${i}`}
                  checked={selected.includes(o)}
                  onCheckedChange={(checked) =>
                    onChange(checked ? [...selected, o] : selected.filter((v) => v !== o))
                  }
                />
                <span className="leading-5">{o}</span>
              </Label>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    );
  else if (field.type === "date")
    control = (
      <DateField
        id={id}
        value={value}
        minToday={Boolean(field.minToday)}
        onChange={onChange}
        invalid={Boolean(error)}
      />
    );
  else if (field.type === "number" && field.prefix)
    control = <MoneyInput id={id} value={value} onChange={onChange} invalid={Boolean(error)} />;
  else
    control = (
      <Input
        id={id}
        className="h-12"
        type={field.type === "email" ? "email" : field.type === "number" ? "number" : "text"}
        min={field.min}
        step={field.step}
        maxLength={field.type === "email" ? 255 : 5000}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-hint`}
      />
    );
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id} className="block leading-6">
        {field.label}
        {field.required && (
          <span className="ml-1 text-destructive" aria-hidden="true">
            *
          </span>
        )}
      </Label>
      {control}
      <p
        id={`${id}-hint`}
        className={error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
        role={error ? "alert" : undefined}
      >
        {error || field.help}
      </p>
    </div>
  );
}
