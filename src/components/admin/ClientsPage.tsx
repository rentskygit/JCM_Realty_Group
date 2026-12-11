import { LeadsSyncPanel } from "@/components/admin/LeadsSyncPanel";
import { ClientColumnsMenu, ClientFiltersBar } from "@/components/admin/ClientFiltersBar";
import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  UserPlus,
  FileCheck2,
  FileText,
  ChevronLeft,
  ChevronRight,
  Eye,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { CompanyCell } from "@/components/admin/CompanySwitcher";
import { useAllCompanies, useSwitchCompany } from "@/hooks/useCompany";
import { clientsQuery, agentsQuery, clientPropertiesQuery } from "@/lib/clients-query";
import { assignClient, setClientProperty } from "@/lib/clients.functions";
import {
  clientsFilters,
  CLIENT_STATUS_LABELS,
  CLIENT_STATUS_STYLES,
  CLIENT_COLUMNS,
  type ClientColumnKey,
  formatClientPhone,
  roleLabel,
  assignmentInput,
  type ClientsFilters,
  type ClientRow,
} from "@/lib/clients";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ClientView } from "@/components/admin/ClientDetailPage";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
function Initial({ name }: { name: string | null }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted font-semibold text-muted-foreground">
      {(name || "U").charAt(0).toUpperCase()}
    </span>
  );
}
const statusStyles = CLIENT_STATUS_STYLES;
function FilterSelect({
  id,
  label,
  value,
  onChange,
  children,
  disabled = false,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger
          id={id}
          className="h-11 min-w-0 text-left [&>span]:block [&>span]:min-w-0 [&>span]:truncate"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-w-[min(36rem,calc(100vw-2rem))]">{children}</SelectContent>
      </Select>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
export function ClientsPage({
  filters,
  view,
}: {
  filters: ClientsFilters;
  view?: string | undefined;
}) {
  const { data } = useSuspenseQuery(clientsQuery(filters));
  const { data: agents } = useSuspenseQuery(agentsQuery);
  const { data: properties } = useSuspenseQuery(clientPropertiesQuery);
  const { hasModule } = useAuth();
  const allCompanies = useAllCompanies();
  const switchCompany = useSwitchCompany();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const assign = useServerFn(assignClient);
  const setProperty = useServerFn(setClientProperty);
  // Sin "clients_assign" (p. ej. Advisers) solo se puede cambiar la propiedad de interés.
  const canAssignAgent = hasModule("clients_assign");
  // Columnas visibles (se recuerdan en este navegador)
  const [columns, setColumns] = useState<ClientColumnKey[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("jcm.clients.columns") ?? "null") as unknown;
      if (Array.isArray(saved)) {
        const keys = CLIENT_COLUMNS.map((c) => c.key).filter((k) => saved.includes(k));
        if (keys.length) return keys;
      }
    } catch {
      /* sin almacenamiento: se usan las columnas por defecto */
    }
    return CLIENT_COLUMNS.filter((c) => c.default).map((c) => c.key);
  });
  function changeColumns(next: ClientColumnKey[]) {
    setColumns(next);
    try {
      localStorage.setItem("jcm.clients.columns", JSON.stringify(next));
    } catch {
      /* ignorar */
    }
  }
  const show = (key: ClientColumnKey) => columns.includes(key);
  const [selected, setSelected] = useState<ClientRow | null>(null);
  const [agentId, setAgentId] = useState("unassigned");
  const [propertyId, setPropertyId] = useState("unassigned");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  function open(client: ClientRow) {
    setSelected(client);
    setAgentId(client.assigned_adviser_id ?? "unassigned");
    setPropertyId(client.property_of_interest_id ?? "unassigned");
    setError("");
  }
  async function save() {
    if (!selected) return;
    const input = assignmentInput.safeParse({
      clientId: selected.id,
      agentId: agentId === "unassigned" ? null : agentId,
      propertyId: propertyId === "unassigned" ? null : propertyId,
    });
    if (!input.success) {
      setError("Please select a valid agent and property.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (canAssignAgent) await assign({ data: input.data });
      else
        await setProperty({
          data: { clientId: input.data.clientId, propertyId: input.data.propertyId },
        });
      toast.success(canAssignAgent ? "Client assignment updated" : "Property of interest updated");
      await qc.invalidateQueries({ queryKey: ["clients"] });
      setSelected(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save assignment.");
    } finally {
      setSaving(false);
    }
  }
  const pages = Math.max(1, Math.ceil(data.total / 20));
  return (
    <div>
      <h1 className="mb-8 text-3xl">Client Management</h1>
      <LeadsSyncPanel />
      <ClientFiltersBar
        key={JSON.stringify({ ...filters, page: 0 })}
        filters={filters}
        agents={agents}
        properties={properties}
        onApply={(f) => {
          const parsed = clientsFilters.safeParse(f);
          if (!parsed.success) {
            toast.error("Please check the filters.");
            return;
          }
          void navigate({ to: "/admin/clients", search: parsed.data });
        }}
      />
      {view ? (
        <ClientView
          id={view}
          onBack={() => void navigate({ to: "/admin/clients", search: filters })}
        />
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <h2 className="text-xl">All clients</h2>
            <Badge variant="secondary">{data.total}</Badge>
            <div className="ml-auto">
              <ClientColumnsMenu visible={columns} onChange={changeColumns} />
            </div>
          </div>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted">
                <tr>
                  {[
                    ...(allCompanies ? ["Company"] : []),
                    ...CLIENT_COLUMNS.filter((c) => show(c.key)).map((c) => c.label),
                    "Actions",
                  ].map((v) => (
                    <th key={v} className="whitespace-nowrap p-4 font-medium">
                      {v}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((c) => (
                  <tr
                    key={`${c.id}-${c.company_id ?? "none"}`}
                    className="border-b border-border last:border-0"
                  >
                    {allCompanies && (
                      <td className="p-4">
                        <CompanyCell name={c.company_name} />
                      </td>
                    )}
                    {show("client") && (
                      <td className="p-4">
                        <div className="flex min-w-40 items-center gap-3">
                          <Initial name={c.name} />
                          <span className="font-medium">{c.name || "—"}</span>
                        </div>
                      </td>
                    )}
                    {show("email") && (
                      <td className="max-w-56 break-all p-4">
                        {c.phone_only ? (
                          <span className="text-muted-foreground">Phone sign-in only</span>
                        ) : (
                          c.email || "—"
                        )}
                      </td>
                    )}
                    {show("phone") && (
                      <td className="whitespace-nowrap p-4">{formatClientPhone(c.phone)}</td>
                    )}
                    {show("status") && (
                      <td className="p-4">
                        <Badge variant="outline" className={statusStyles[c.status]}>
                          {CLIENT_STATUS_LABELS[c.status]}
                        </Badge>
                        {c.status === "rented" && c.rented_property && (
                          <p className="mt-1 max-w-48 truncate text-xs text-muted-foreground">
                            {c.rented_property.address} — {c.rented_property.unit_type}
                          </p>
                        )}
                      </td>
                    )}
                    {show("property") && (
                      <td className="min-w-44 p-4">
                        {c.property ? `${c.property.address} — ${c.property.unit_type}` : "—"}
                      </td>
                    )}
                    {show("agent") && (
                      <td className="min-w-44 p-4">
                        {c.agent ? (
                          <div className="flex items-center gap-3">
                            <Initial name={c.agent.name} />
                            <span>{c.agent.name || "—"}</span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">Not assigned</span>
                        )}
                      </td>
                    )}
                    {show("registered") && (
                      <td className="whitespace-nowrap p-4">
                        {c.created_at
                          ? new Date(c.created_at).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })
                          : "—"}
                      </td>
                    )}
                    {show("stage") && (
                      <td className="whitespace-nowrap p-4">
                        {c.lead_stage ?? (
                          <span className="text-muted-foreground">Not in Airtable</span>
                        )}
                      </td>
                    )}
                    {show("account") && (
                      <td className="p-4">
                        <Badge
                          variant="outline"
                          className={
                            c.account === "pending"
                              ? "border-warning-border bg-warning text-warning-foreground"
                              : ""
                          }
                        >
                          {c.account === "pending"
                            ? "Pending activation"
                            : c.account === "activated"
                              ? "Activated"
                              : "Website"}
                        </Badge>
                      </td>
                    )}
                    {show("qualification") && (
                      <td className="p-4">{c.qualification_id ? "Yes" : "No"}</td>
                    )}
                    {show("application") && (
                      <td className="p-4">{c.application_id ? "Yes" : "No"}</td>
                    )}
                    {show("showings") && <td className="p-4 tabular-nums">{c.showings_count}</td>}
                    <td className="p-4">
                      <div className="flex gap-2">
                        <Button
                          size="icon"
                          variant="outline"
                          title="View client"
                          aria-label={`View ${c.name || "client"}`}
                          onClick={async () => {
                            // In "All companies", a client is opened inside their company.
                            if (allCompanies && c.company_id) await switchCompany(c.company_id);
                            void navigate({
                              to: "/admin/clients",
                              search: { ...filters, view: c.id },
                            });
                          }}
                        >
                          <Eye />
                        </Button>
                        {hasModule("clients") && (
                          <Button
                            size="icon"
                            variant="outline"
                            title="Assign"
                            aria-label={`Assign ${c.name || "client"}`}
                            onClick={() => open(c)}
                          >
                            <UserPlus />
                          </Button>
                        )}
                        {c.qualification_id && hasModule("qualifications") && (
                          <Button asChild size="icon" variant="ghost">
                            <Link
                              to="/admin/qualifications/$id"
                              params={{ id: c.qualification_id }}
                              aria-label="View qualification"
                              title="View qualification"
                            >
                              <FileCheck2 />
                            </Link>
                          </Button>
                        )}
                        {c.application_id && hasModule("applications") && (
                          <Button asChild size="icon" variant="ghost">
                            <Link
                              to="/admin/applications/$id"
                              params={{ id: c.application_id }}
                              aria-label="View application"
                              title="View application"
                            >
                              <FileText />
                            </Link>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!data.rows.length && (
                  <tr>
                    <td
                      colSpan={columns.length + (allCompanies ? 2 : 1)}
                      className="p-12 text-center text-muted-foreground"
                    >
                      No clients match the current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="mt-5 flex items-center justify-between gap-4 text-sm">
            <span>
              Page {filters.page} of {pages}
            </span>
            <div className="flex gap-2">
              <Button
                size="icon"
                variant="outline"
                title="Previous page"
                aria-label="Previous page"
                disabled={filters.page <= 1}
                onClick={() =>
                  void navigate({
                    to: "/admin/clients",
                    search: { ...filters, page: filters.page - 1 },
                  })
                }
              >
                <ChevronLeft />
              </Button>
              <Button
                size="icon"
                variant="outline"
                title="Next page"
                aria-label="Next page"
                disabled={filters.page >= pages}
                onClick={() =>
                  void navigate({
                    to: "/admin/clients",
                    search: { ...filters, page: filters.page + 1 },
                  })
                }
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        </>
      )}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open && !saving) setSelected(null);
        }}
      >
        <DialogContent className="w-[calc(100%-2rem)] max-w-lg overflow-hidden">
          <DialogHeader className="min-w-0">
            <DialogTitle>{canAssignAgent ? "Assign client" : "Property of interest"}</DialogTitle>
            <DialogDescription>
              {canAssignAgent
                ? `Assigning an agent and/or property of interest to ${selected?.name || "this client"}.`
                : `Choose the property of interest for ${selected?.name || "this client"}.`}
            </DialogDescription>
          </DialogHeader>
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
            className="min-w-0 space-y-5"
          >
            <FilterSelect
              id="assign-agent"
              label="Agent"
              value={agentId}
              onChange={setAgentId}
              disabled={!canAssignAgent}
              {...(canAssignAgent
                ? {}
                : { hint: "Only Admin, Manager and Super Admin users can change the agent." })}
            >
              <SelectItem value="unassigned">— Not assigned —</SelectItem>
              {selected?.agent && !agents.some((a) => a.id === selected.agent?.id) && (
                <SelectItem value={selected.agent.id}>
                  {selected.agent.name || "Current agent"} (not eligible)
                </SelectItem>
              )}
              {agents.map((a) => (
                <SelectItem key={a.id} value={a.id} className="whitespace-normal">
                  {a.name} — {a.email} ({a.roles.map(roleLabel).join(", ")})
                </SelectItem>
              ))}
            </FilterSelect>
            {!agents.length && (
              <p className="text-sm text-muted-foreground">
                No users with Admin, Super Admin, Manager, or Adviser role exist yet.
              </p>
            )}
            <FilterSelect
              id="assign-property"
              label="Property of interest"
              value={propertyId}
              onChange={setPropertyId}
            >
              <SelectItem value="unassigned">— Not assigned —</SelectItem>
              {selected?.property && !properties.some((p) => p.id === selected.property?.id) && (
                <SelectItem value={selected.property.id}>
                  {selected.property.address} — {selected.property.unit_type} (current)
                </SelectItem>
              )}
              {properties.map((p) => (
                <SelectItem key={p.id} value={p.id} className="whitespace-normal">
                  {p.address} — {p.unit_type}, {p.city}
                </SelectItem>
              ))}
            </FilterSelect>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setSelected(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : canAssignAgent ? "Save assignment" : "Save property"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
