import { useState, type ReactNode } from "react";
import { DateInput } from "@/components/ui/date-input";
import {
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  CircleDot,
  ClipboardCheck,
  Columns3,
  FileText,
  House,
  KeyRound,
  Layers,
  Mail,
  Phone,
  Plus,
  Search,
  User,
  UserCheck,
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
  ACCOUNT_LABELS,
  CLIENT_COLUMNS,
  CLIENT_FILTERS,
  CLIENT_STATUSES,
  CLIENT_STATUS_LABELS,
  LEAD_STAGES,
  clearFilter,
  defaultClientsFilters,
  filterIsActive,
  roleLabel,
  type Agent,
  type ClientColumnKey,
  type ClientFilterKey,
  type ClientProperty,
  type ClientsFilters,
} from "@/lib/clients";

// Icono de cada filtro
const FILTER_ICONS: Record<ClientFilterKey, LucideIcon> = {
  status: CircleDot,
  agent: UserCheck,
  property: House,
  name: User,
  email: Mail,
  phone: Phone,
  registered: CalendarDays,
  qualification: ClipboardCheck,
  application: FileText,
  showing: CalendarCheck,
  stage: Layers,
  account: KeyRound,
};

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

// Filtros de clientes al estilo Airtable: se eligen en "Add filter" y aparece su casilla.
export function ClientFiltersBar({
  filters,
  agents,
  properties,
  onApply,
}: {
  filters: ClientsFilters;
  agents: Agent[];
  properties: ClientProperty[];
  onApply: (f: ClientsFilters) => void;
}) {
  const [draft, setDraft] = useState(filters);
  const [shown, setShown] = useState<ClientFilterKey[]>(() =>
    CLIENT_FILTERS.map((f) => f.key).filter((k) => filterIsActive(k, filters)),
  );
  const set = (patch: Partial<ClientsFilters>) => setDraft((d) => ({ ...d, ...patch }));
  const remove = (key: ClientFilterKey) => {
    setShown((s) => s.filter((k) => k !== key));
    const next = clearFilter(key, draft);
    setDraft(next);
    // Si el filtro ya estaba aplicado, se quita de la lista de inmediato.
    if (filterIsActive(key, filters))
      onApply({ ...clearFilter(key, filters), search: next.search, page: 1 });
  };
  const yesNo = (key: "qualification" | "application" | "showing", yes: string, no: string) => (
    <Choice
      id={`f-${key}`}
      value={draft[key]}
      onChange={(v) => set({ [key]: v } as Partial<ClientsFilters>)}
    >
      <SelectItem value="all">Any</SelectItem>
      <SelectItem value="yes">{yes}</SelectItem>
      <SelectItem value="no">{no}</SelectItem>
    </Choice>
  );

  const control = (key: ClientFilterKey): ReactNode => {
    switch (key) {
      case "status":
        return (
          <Choice
            id="f-status"
            value={draft.status}
            onChange={(v) => set({ status: v as ClientsFilters["status"] })}
          >
            <SelectItem value="all">Any status</SelectItem>
            {CLIENT_STATUSES.map((v) => (
              <SelectItem key={v} value={v}>
                {CLIENT_STATUS_LABELS[v]}
              </SelectItem>
            ))}
          </Choice>
        );
      case "agent":
        return (
          <Choice id="f-agent" value={draft.agent} onChange={(v) => set({ agent: v })}>
            <SelectItem value="all">Any agent</SelectItem>
            <SelectItem value="unassigned">Unassigned</SelectItem>
            {agents.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name || a.email} ({a.roles.map(roleLabel).join(", ")})
              </SelectItem>
            ))}
          </Choice>
        );
      case "property":
        return (
          <Choice id="f-property" value={draft.property} onChange={(v) => set({ property: v })}>
            <SelectItem value="all">Any property</SelectItem>
            <SelectItem value="unassigned">No property</SelectItem>
            {properties.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.address} — {p.unit_type}
              </SelectItem>
            ))}
          </Choice>
        );
      case "name":
      case "email":
      case "phone":
        return (
          <Input
            id={`f-${key}`}
            className="h-10"
            maxLength={key === "email" ? 254 : key === "phone" ? 20 : 100}
            inputMode={key === "phone" ? "tel" : key === "email" ? "email" : "text"}
            placeholder={key === "phone" ? "Digits, e.g. 617555" : "Contains…"}
            value={draft[key]}
            onChange={(e) => set({ [key]: e.target.value } as Partial<ClientsFilters>)}
          />
        );
      case "registered":
        return (
          <div className="flex items-center gap-2">
            <DateInput
              clearable
              id="f-registered"
              className="h-10 min-w-0"
              aria-label="From"
              value={draft.from}
              onChange={(value) => set({ from: value })}
            />
            <span className="text-muted-foreground">–</span>
            <DateInput
              clearable
              className="h-10 min-w-0"
              aria-label="To"
              value={draft.to}
              min={draft.from || undefined}
              onChange={(value) => set({ to: value })}
            />
          </div>
        );
      case "qualification":
        return yesNo("qualification", "Has a qualification", "No qualification");
      case "application":
        return yesNo("application", "Has an application", "No application");
      case "showing":
        return yesNo("showing", "Has showings", "No showings");
      case "stage":
        return (
          <Choice
            id="f-stage"
            value={draft.stage}
            onChange={(v) => set({ stage: v as ClientsFilters["stage"] })}
          >
            <SelectItem value="all">Any stage</SelectItem>
            <SelectItem value="none">Not in Airtable</SelectItem>
            {LEAD_STAGES.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </Choice>
        );
      case "account":
        return (
          <Choice
            id="f-account"
            value={draft.account}
            onChange={(v) => set({ account: v as ClientsFilters["account"] })}
          >
            <SelectItem value="all">Any account</SelectItem>
            {Object.entries(ACCOUNT_LABELS).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </Choice>
        );
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (draft.from && draft.to && draft.from > draft.to) {
          set({ to: draft.from });
          return;
        }
        onApply({ ...draft, page: 1 });
      }}
      className="mb-8 border-y border-border py-6"
    >
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-end">
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="client-search" className="h-5 leading-5">
            Search
          </Label>
          <Input
            id="client-search"
            className="m-0 h-11"
            maxLength={100}
            placeholder="Name, email or phone…"
            value={draft.search}
            onChange={(e) => set({ search: e.target.value })}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="add-filter" className="h-5 leading-5">
            Add filter
          </Label>
          {/* Selección múltiple: cada campo marcado agrega su casilla de filtro */}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                id="add-filter"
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
            <PopoverContent align="end" className="w-64 p-2">
              <p className="px-2 pb-2 pt-1 text-xs text-muted-foreground">
                Choose the fields to filter by
              </p>
              {CLIENT_FILTERS.map((f) => (
                <label
                  key={f.key}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                >
                  <Checkbox
                    checked={shown.includes(f.key)}
                    onCheckedChange={(on) =>
                      on === true
                        ? setShown((s) =>
                            CLIENT_FILTERS.map((x) => x.key).filter(
                              (k) => k === f.key || s.includes(k),
                            ),
                          )
                        : remove(f.key)
                    }
                  />
                  {(() => {
                    const Icon = FILTER_ICONS[f.key];
                    return (
                      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    );
                  })()}
                  {f.label}
                </label>
              ))}
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {shown.length > 0 && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((key) => (
            <div key={key} className="min-w-0 rounded-lg border border-border bg-surface p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <Label htmlFor={`f-${key}`} className="flex items-center gap-2 text-sm font-medium">
                  {(() => {
                    const Icon = FILTER_ICONS[key];
                    return <Icon className="size-4 text-muted-foreground" aria-hidden="true" />;
                  })()}
                  {CLIENT_FILTERS.find((f) => f.key === key)?.label}
                </Label>
                <button
                  type="button"
                  className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label={`Remove ${CLIENT_FILTERS.find((f) => f.key === key)?.label} filter`}
                  onClick={() => remove(key)}
                >
                  <X className="size-4" />
                </button>
              </div>
              {control(key)}
            </div>
          ))}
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
            setDraft(defaultClientsFilters);
            setShown([]);
            onApply(defaultClientsFilters);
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
export function ClientColumnsMenu({
  visible,
  onChange,
}: {
  visible: ClientColumnKey[];
  onChange: (v: ClientColumnKey[]) => void;
}) {
  const hidden = CLIENT_COLUMNS.length - visible.length;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm">
          <Columns3 /> {hidden ? `${hidden} hidden field${hidden === 1 ? "" : "s"}` : "Fields"}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-3">
        <p className="mb-2 text-sm font-medium">Show in the table</p>
        <div className="space-y-2">
          {CLIENT_COLUMNS.map((c) => (
            <label key={c.key} className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox
                checked={visible.includes(c.key)}
                disabled={c.key === "client" && visible.includes("client") && visible.length === 1}
                onCheckedChange={(on) =>
                  onChange(
                    on === true
                      ? CLIENT_COLUMNS.map((x) => x.key).filter(
                          (k) => k === c.key || visible.includes(k),
                        )
                      : visible.filter((k) => k !== c.key),
                  )
                }
              />
              {c.label}
            </label>
          ))}
        </div>
        <div className="mt-3 flex gap-2 border-t border-border pt-3">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onChange(CLIENT_COLUMNS.map((c) => c.key))}
          >
            Show all
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onChange(CLIENT_COLUMNS.filter((c) => c.default).map((c) => c.key))}
          >
            Reset
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
