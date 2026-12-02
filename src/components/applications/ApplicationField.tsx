import { useState } from "react";
import PhoneInput from "react-phone-number-input";
import { format, parseISO } from "date-fns";
import { CalendarDays, Lock } from "lucide-react";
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
import { optionEntries, type AppFieldDef, type AppData } from "@/lib/forms/application-schema";
import { localToday } from "@/lib/application-validation";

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
          setDraft(formatted.replace(/,/g, ""));
          setFocused(true);
        }}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const v = e.target.value.replace(/,/g, "");
          if (/^\d*\.?\d{0,2}$/.test(v)) {
            setDraft(v);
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
  maxToday,
  locked,
  onChange,
  invalid,
}: {
  id: string;
  value: unknown;
  maxToday: boolean;
  locked: boolean;
  onChange: (v: unknown) => void;
  invalid: boolean;
}) {
  const [open, setOpen] = useState(false);
  const date = typeof value === "string" && value ? parseISO(value) : undefined;
  const valid = date && !Number.isNaN(date.getTime()) ? date : undefined;
  const today = parseISO(localToday());
  const label = valid ? format(valid, "MM/dd/yyyy") : "MM/DD/YYYY";
  if (locked)
    return (
      <div
        id={id}
        aria-describedby={`${id}-hint`}
        className="flex h-12 w-full items-center justify-between rounded-md border border-input bg-muted px-3 text-sm"
      >
        <span>{label}</span>
        <Lock className="size-4 text-muted-foreground" aria-label="Locked" />
      </div>
    );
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
          <span>{label}</span>
          <CalendarDays className="size-4 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          captionLayout="dropdown"
          startMonth={new Date(1900, 0)}
          endMonth={maxToday ? today : new Date(today.getFullYear() + 5, 11)}
          {...(valid ? { selected: valid, defaultMonth: valid } : {})}
          disabled={maxToday ? { after: today } : undefined}
          onSelect={(d) => {
            onChange(d ? localToday(d) : "");
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export function ApplicationField({
  fieldKey,
  field,
  data,
  error,
  staff,
  onChange,
}: {
  fieldKey: string;
  field: AppFieldDef;
  data: AppData;
  error: string | undefined;
  staff: boolean;
  onChange: (v: unknown) => void;
}) {
  const id = `app-${fieldKey}`;
  const value = data[fieldKey];
  const text = typeof value === "string" || typeof value === "number" ? String(value) : "";

  if (field.type === "heading")
    return (
      <div className="border-b border-border pb-2 sm:col-span-2">
        <h3 className="text-sm font-bold uppercase tracking-wide text-brand-blue">{field.text}</h3>
        {field.subtext && <p className="mt-1 text-sm text-muted-foreground">{field.subtext}</p>}
      </div>
    );

  if (field.type === "checkbox")
    return (
      <div className="rounded-lg border border-field-border bg-surface p-4 sm:col-span-2">
        <div className="flex items-start gap-3">
          <Checkbox
            id={id}
            checked={value === true || value === "true"}
            onCheckedChange={(v) => onChange(v === true)}
          />
          <Label htmlFor={id} className="leading-5">
            {field.label}
          </Label>
        </div>
      </div>
    );

  let control;
  if (field.type === "single_check")
    control = (
      <div
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
        className="flex flex-wrap gap-2"
      >
        {optionEntries(field).map(([val, label]) => {
          const checked = text === val;
          return (
            <Label
              key={val}
              htmlFor={`${id}-${val}`}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 leading-5 ${
                checked ? "border-brand-blue bg-brand-blue/5 font-semibold" : "border-field-border"
              }`}
            >
              <Checkbox
                id={`${id}-${val}`}
                role="radio"
                aria-checked={checked}
                checked={checked}
                onCheckedChange={() => onChange(checked ? "" : val)}
              />
              <span>{label}</span>
            </Label>
          );
        })}
      </div>
    );
  else if (field.type === "phone")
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
  else if (field.type === "select") {
    const options = optionEntries(field);
    control = (
      <Select value={options.some(([v]) => v === text) ? text : ""} onValueChange={onChange}>
        <SelectTrigger
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-hint`}
          className="h-12"
        >
          <SelectValue placeholder="Select an option" />
        </SelectTrigger>
        <SelectContent>
          {options.map(([v, label]) => (
            <SelectItem key={v} value={v}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  } else if (field.type === "date")
    control = (
      <DateField
        id={id}
        value={value}
        maxToday={Boolean(field.maxToday)}
        locked={Boolean(field.autoToday) && !staff}
        onChange={onChange}
        invalid={Boolean(error)}
      />
    );
  else if (field.type === "number" && field.prefix)
    control = <MoneyInput id={id} value={value} onChange={onChange} invalid={Boolean(error)} />;
  else if (field.type === "zip")
    control = (
      <Input
        id={id}
        className="h-12"
        inputMode="numeric"
        maxLength={5}
        value={text}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 5))}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-hint`}
      />
    );
  else
    control = (
      <Input
        id={id}
        className="h-12"
        type={field.type === "email" ? "email" : field.type === "number" ? "number" : "text"}
        inputMode={field.numeric ? "numeric" : undefined}
        min={field.min}
        maxLength={field.maxlength ?? (field.type === "email" ? 255 : 5000)}
        placeholder={field.placeholder}
        value={text}
        onChange={(e) =>
          onChange(field.numeric ? e.target.value.replace(/\D/g, "") : e.target.value)
        }
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-hint`}
      />
    );

  return (
    <div
      className={`min-w-0 space-y-2 ${
        field.type === "textarea" || field.type === "single_check" ? "sm:col-span-2" : ""
      }`}
    >
      <Label
        id={`${id}-label`}
        htmlFor={field.type === "single_check" ? undefined : id}
        className="block leading-6"
      >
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
