import { useMemo, useState, type ReactNode } from "react";
import { DateInput } from "@/components/ui/date-input";
import {
  AlignLeft,
  BedDouble,
  CalendarCheck,
  CalendarDays,
  SquareCheck,
  ChevronDown,
  CircleDot,
  Clock,
  Columns3,
  DollarSign,
  Gauge,
  Hash,
  Landmark,
  ListChecks,
  Mail,
  MapPin,
  PawPrint,
  Phone,
  Plus,
  Search,
  Tags,
  Ticket,
  TextCursorInput,
  User,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  defaultQualificationFilters,
  type QualificationFilters,
} from "@/lib/qualification-validation";
import {
  BASE_FILTERS,
  DEFAULT_QUAL_COLUMNS,
  QUAL_COLUMNS,
  QUAL_FIELDS,
  joinRange,
  qualField,
  splitRange,
  validFieldFilter,
  type QualFilterId,
} from "@/lib/qualification-list";

// Icono de cada filtro: algunos campos tienen uno propio, el resto según su tipo
const KEY_ICONS: Record<string, LucideIcon> = {
  name: User,
  last_name: User,
  cities: MapPin,
  bedrooms: BedDouble,
  voucher_bedrooms: BedDouble,
  rent_budget: DollarSign,
  monthly_income: DollarSign,
  pet_type: PawPrint,
  pet_type_other: PawPrint,
  people_count: Users,
  adults_count: Users,
  minors_count: Users,
  voucher_household_size: Users,
  credit_score: Gauge,
  voucher_credit_score: Gauge,
  voucher_type: Ticket,
  housing_authority: Landmark,
  showing_date: CalendarCheck,
  showing_time: Clock,
  available_time: Clock,
};
const TYPE_ICONS: Record<string, LucideIcon> = {
  text: TextCursorInput,
  email: Mail,
  phone: Phone,
  textarea: AlignLeft,
  checkbox: SquareCheck,
  select: CircleDot,
  multiselect: ListChecks,
  date: CalendarDays,
  number: Hash,
};
function filterIcon(id: QualFilterId): LucideIcon {
  if (id === "type") return Tags;
  if (id === "updated") return CalendarDays;
  const f = qualField(id.slice(6));
  return (f && (KEY_ICONS[f.key] ?? TYPE_ICONS[f.field.type])) || CircleDot;
}
function filterLabel(id: QualFilterId) {
  return BASE_FILTERS.find((f) => f.id === id)?.label ?? qualField(id.slice(6))?.label ?? id;
}
const ALL_FILTERS: { id: QualFilterId; label: string; group: string }[] = [
  ...BASE_FILTERS.map((f) => ({ ...f, group: "General" })),
  ...QUAL_FIELDS.map((f) => ({
    id: `field:${f.key}` as QualFilterId,
    label: f.label,
    group: f.group,
  })),
];
function activeIds(f: QualificationFilters): QualFilterId[] {
  return ALL_FILTERS.map((x) => x.id).filter((id) =>
    id === "type"
      ? f.type !== "all"
      : id === "updated"
        ? Boolean(f.dateFrom || f.dateTo)
        : Boolean(f.fields[id.slice(6)]),
  );
}
function cleared(id: QualFilterId, f: QualificationFilters): QualificationFilters {
  if (id === "type") return { ...f, type: "all" };
  if (id === "updated") return { ...f, dateFrom: "", dateTo: "" };
  const fields = { ...f.fields };
  delete fields[id.slice(6)];
  return { ...f, fields };
}

function Choice({
  id,
  value,
  onChange,
  children,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        id={id}
        className="h-10 min-w-0 text-left [&>span]:block [&>span]:min-w-0 [&>span]:truncate"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-w-[min(36rem,calc(100vw-2rem))]">{children}</SelectContent>
    </Select>
  );
}

// Lista con buscador y grupos (para elegir filtros o columnas)
function FieldPicker<T extends string>({
  items,
  selected,
  onToggle,
  icon,
  isLocked,
}: {
  items: { id: T; label: string; group: string }[];
  selected: T[];
  onToggle: (id: T, on: boolean) => void;
  icon?: (id: T) => LucideIcon;
  isLocked?: (id: T) => boolean;
}) {
  const [find, setFind] = useState("");
  const shown = items.filter((i) => i.label.toLowerCase().includes(find.trim().toLowerCase()));
  const groups = [...new Set(shown.map((i) => i.group))];
  return (
    <div>
      <Input
        className="mb-2 h-9"
        placeholder="Find a field…"
        aria-label="Find a field"
        value={find}
        onChange={(e) => setFind(e.target.value)}
      />
      <div className="max-h-80 overflow-y-auto pr-1">
        {groups.map((g) => (
          <div key={g} className="mb-1">
            <p className="px-2 pb-1 pt-2 text-xs font-medium text-muted-foreground">{g}</p>
            {shown
              .filter((i) => i.group === g)
              .map((i) => {
                const Icon = icon?.(i.id);
                return (
                  <label
                    key={i.id}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                  >
                    <Checkbox
                      checked={selected.includes(i.id)}
                      disabled={isLocked?.(i.id)}
                      onCheckedChange={(on) => onToggle(i.id, on === true)}
                    />
                    {Icon && (
                      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    )}
                    <span className="min-w-0 truncate">{i.label}</span>
                  </label>
                );
              })}
          </div>
        ))}
        {!shown.length && (
          <p className="px-2 py-3 text-sm text-muted-foreground">No fields found.</p>
        )}
      </div>
    </div>
  );
}

// Filtros de qualifications al estilo Airtable: se eligen en "Add filter" y aparece su casilla.
export function QualificationFiltersBar({
  filters,
  onApply,
}: {
  filters: QualificationFilters;
  onApply: (f: QualificationFilters) => void;
}) {
  const [draft, setDraft] = useState(filters);
  const [shown, setShown] = useState<QualFilterId[]>(() => activeIds(filters));
  const order = useMemo(() => ALL_FILTERS.map((f) => f.id), []);
  const set = (patch: Partial<QualificationFilters>) => setDraft((d) => ({ ...d, ...patch }));
  const setField = (key: string, value: string) =>
    setDraft((d) => ({ ...d, fields: { ...d.fields, [key]: value } }));
  const remove = (id: QualFilterId) => {
    setShown((s) => s.filter((k) => k !== id));
    const next = cleared(id, draft);
    setDraft(next);
    // Si el filtro ya estaba aplicado, se quita de la lista de inmediato.
    if (activeIds(filters).includes(id))
      onApply({ ...cleared(id, filters), search: next.search, page: 1 });
  };

  const control = (id: QualFilterId): ReactNode => {
    if (id === "type")
      return (
        <Choice
          id="f-type"
          value={draft.type}
          onChange={(v) => set({ type: v as QualificationFilters["type"] })}
        >
          <SelectItem value="all">Any type</SelectItem>
          <SelectItem value="standard">Standard</SelectItem>
          <SelectItem value="voucher">Voucher</SelectItem>
          <SelectItem value="walkin">Walk-in</SelectItem>
        </Choice>
      );
    if (id === "updated")
      return (
        <div className="flex items-center gap-2">
          <DateInput
            clearable
            id="f-updated"
            className="h-10 min-w-0"
            aria-label="From"
            value={draft.dateFrom}
            onChange={(value) => set({ dateFrom: value })}
          />
          <span className="text-muted-foreground">–</span>
          <DateInput
            clearable
            className="h-10 min-w-0"
            aria-label="To"
            value={draft.dateTo}
            min={draft.dateFrom || undefined}
            onChange={(value) => set({ dateTo: value })}
          />
        </div>
      );
    const key = id.slice(6);
    const f = qualField(key);
    if (!f) return null;
    const value = draft.fields[key] ?? "";
    const domId = `f-${id}`;
    switch (f.field.type) {
      case "checkbox":
        return (
          <Choice
            id={domId}
            value={value || "__any"}
            onChange={(v) => setField(key, v === "__any" ? "" : v)}
          >
            <SelectItem value="__any">Any</SelectItem>
            <SelectItem value="yes">Yes</SelectItem>
            <SelectItem value="no">No</SelectItem>
          </Choice>
        );
      case "select":
      case "multiselect":
        return (
          <Choice
            id={domId}
            value={value || "__any"}
            onChange={(v) => setField(key, v === "__any" ? "" : v)}
          >
            <SelectItem value="__any">Any</SelectItem>
            {(f.field.options ?? []).map((o) => (
              <SelectItem key={o} value={o}>
                {o}
              </SelectItem>
            ))}
          </Choice>
        );
      case "date":
      case "number": {
        const { from, to } = splitRange(value);
        const isDate = f.field.type === "date";
        const props = isDate
          ? { type: "date" }
          : { type: "number", min: 0, step: "any", inputMode: "decimal" as const };
        return (
          <div className="flex items-center gap-2">
            <Input
              id={domId}
              {...props}
              className="h-10 min-w-0"
              aria-label={isDate ? "From" : "Minimum"}
              placeholder={isDate ? undefined : "Min"}
              value={from}
              onChange={(e) => setField(key, joinRange(e.target.value, to))}
            />
            <span className="text-muted-foreground">–</span>
            <Input
              {...props}
              className="h-10 min-w-0"
              aria-label={isDate ? "To" : "Maximum"}
              placeholder={isDate ? undefined : "Max"}
              value={to}
              min={isDate ? from || undefined : 0}
              onChange={(e) => setField(key, joinRange(from, e.target.value))}
            />
          </div>
        );
      }
      default:
        return (
          <Input
            id={domId}
            className="h-10"
            maxLength={f.field.type === "phone" ? 20 : 100}
            inputMode={
              f.field.type === "phone" ? "tel" : f.field.type === "email" ? "email" : "text"
            }
            placeholder={f.field.type === "phone" ? "Digits, e.g. 617555" : "Contains…"}
            value={value}
            onChange={(e) => setField(key, e.target.value)}
          />
        );
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (draft.dateFrom && draft.dateTo && draft.dateFrom > draft.dateTo) {
          set({ dateTo: draft.dateFrom });
          return;
        }
        // Solo se envían los filtros con un valor válido
        const fields = Object.fromEntries(
          Object.entries(draft.fields)
            .map(([k, v]) => [k, v.trim()] as const)
            .filter(([k, v]) => validFieldFilter(k, v)),
        );
        onApply({ ...draft, fields, page: 1 });
      }}
      className="mb-8 border-y border-border py-6"
    >
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-end">
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="qual-search" className="h-5 leading-5">
            Search
          </Label>
          <Input
            id="qual-search"
            className="m-0 h-11"
            maxLength={100}
            placeholder="Name, email or phone…"
            value={draft.search}
            onChange={(e) => set({ search: e.target.value })}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="qual-add-filter" className="h-5 leading-5">
            Add filter
          </Label>
          {/* Selección múltiple: cada campo marcado agrega su casilla de filtro */}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                id="qual-add-filter"
                type="button"
                variant="outline"
                className="m-0 h-11 w-full justify-between font-normal shadow-sm"
              >
                <span className="flex min-w-0 items-center gap-2 truncate">
                  <Plus className="size-4 shrink-0" />
                  {shown.length
                    ? `${shown.length} filter${shown.length === 1 ? "" : "s"} selected`
                    : "Add filters"}
                </span>
                <ChevronDown className="size-4 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 p-2">
              <p className="px-2 pb-2 pt-1 text-xs text-muted-foreground">
                Choose the fields to filter by
              </p>
              <FieldPicker
                items={ALL_FILTERS}
                selected={shown}
                icon={filterIcon}
                onToggle={(id, on) =>
                  on ? setShown((s) => order.filter((k) => k === id || s.includes(k))) : remove(id)
                }
              />
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {shown.length > 0 && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((id) => {
            const Icon = filterIcon(id);
            return (
              <div key={id} className="min-w-0 rounded-lg border border-border bg-surface p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <Label
                    htmlFor={`f-${id}`}
                    className="flex min-w-0 items-center gap-2 text-sm font-medium"
                  >
                    <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="truncate">{filterLabel(id)}</span>
                  </Label>
                  <button
                    type="button"
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label={`Remove ${filterLabel(id)} filter`}
                    onClick={() => remove(id)}
                  >
                    <X className="size-4" />
                  </button>
                </div>
                {control(id)}
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-5 flex flex-wrap gap-3">
        <Button type="submit">
          <Search />
          Filter
        </Button>
        <Button
          variant="outline"
          type="button"
          onClick={() => {
            setDraft(defaultQualificationFilters);
            setShown([]);
            onApply(defaultQualificationFilters);
          }}
        >
          <X />
          Clear
        </Button>
      </div>
    </form>
  );
}

// Mostrar u ocultar columnas de la tabla (como "Hide fields" en Airtable).
export function QualificationColumnsMenu({
  visible,
  onChange,
}: {
  visible: string[];
  onChange: (v: string[]) => void;
}) {
  const hidden = QUAL_COLUMNS.length - visible.length;
  const order = QUAL_COLUMNS.map((c) => c.key);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm">
          <Columns3 /> {hidden ? `${hidden} hidden field${hidden === 1 ? "" : "s"}` : "Fields"}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-3">
        <p className="mb-2 text-sm font-medium">Show in the table</p>
        <FieldPicker
          items={QUAL_COLUMNS.map((c) => ({ id: c.key, label: c.label, group: c.group }))}
          selected={visible}
          isLocked={(id) => id === "applicant" && visible.length === 1}
          onToggle={(id, on) =>
            onChange(
              on
                ? order.filter((k) => k === id || visible.includes(k))
                : visible.filter((k) => k !== id),
            )
          }
        />
        <div className="mt-3 flex gap-2 border-t border-border pt-3">
          <Button size="sm" variant="ghost" onClick={() => onChange(order)}>
            Show all
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onChange(DEFAULT_QUAL_COLUMNS)}>
            Reset
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
