import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Building2, Crown, LogIn, Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  listCompanies,
  saveCompany,
  searchCompanyOwners,
  setCompanyOwner,
  type CompanyInput,
} from "@/lib/companies.functions";
import { useSwitchCompany } from "@/hooks/useCompany";
import { formatPhone } from "@/lib/phone";

type Company = Awaited<ReturnType<typeof listCompanies>>[number];

const TYPES = {
  owner: "Owner",
  property_manager: "Property manager",
  brokerage: "Brokerage",
} as const;
const STATUS = {
  active: "border-success/30 bg-success/10 text-success",
  pending: "border-warning-border bg-warning text-warning-foreground",
  suspended: "border-destructive/30 bg-destructive/10 text-destructive",
} as const;
const EMPTY: CompanyInput = {
  id: null,
  name: "",
  type: "owner",
  status: "active",
  email: "",
  phone: "",
  website: "",
  address: "",
  city: "",
  state: "MA",
  zip_code: "",
};

// Super Admin: crear empresas, editarlas y asignarles su dueño.
export function CompaniesPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const switchCompany = useSwitchCompany();
  const load = useServerFn(listCompanies);
  const save = useServerFn(saveCompany);
  const companies = useQuery({ queryKey: ["companies", "list"], queryFn: () => load() });
  const [form, setForm] = useState<CompanyInput | null>(null);
  const [saving, setSaving] = useState(false);
  const [ownerFor, setOwnerFor] = useState<Company | null>(null);
  const [filter, setFilter] = useState("");

  async function submit() {
    if (!form) return;
    setSaving(true);
    try {
      await save({ data: form });
      toast.success(form.id ? "Company updated" : "Company created");
      setForm(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["companies"] }),
        qc.invalidateQueries({ queryKey: ["company-context"] }),
      ]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the company.");
    } finally {
      setSaving(false);
    }
  }

  const rows = (companies.data ?? []).filter((c) =>
    [c.name, c.email, c.owner?.name, c.owner?.email].some((v) =>
      v?.toLowerCase().includes(filter.trim().toLowerCase()),
    ),
  );

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl">Companies</h1>
          <p className="mt-2 text-muted-foreground">
            Create companies and assign their owner. Each company only sees and manages its own
            properties, clients and team.
          </p>
        </div>
        <Button onClick={() => setForm(EMPTY)}>
          <Plus /> New company
        </Button>
      </div>

      <div className="relative mt-6 max-w-md">
        <Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" />
        <Input
          aria-label="Search companies"
          placeholder="Search by company or owner"
          className="h-11 pl-9"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      <div className="mt-5 overflow-x-auto border-y border-border">
        <Table>
          <TableHeader>
            <TableRow>
              {["Company", "Type", "Status", "Owner", "Team", "Properties", "Actions"].map((h) => (
                <TableHead key={h}>{h}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {companies.isPending ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  Loading companies…
                </TableCell>
              </TableRow>
            ) : companies.error ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-destructive">
                  {companies.error instanceof Error
                    ? companies.error.message
                    : "Couldn't load companies."}
                </TableCell>
              </TableRow>
            ) : !rows.length ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  No companies found.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <p className="font-medium">{c.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {[c.email, c.phone ? formatPhone(c.phone) : null]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </p>
                  </TableCell>
                  <TableCell>{TYPES[c.type as keyof typeof TYPES] ?? c.type}</TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={`capitalize ${STATUS[c.status as keyof typeof STATUS] ?? ""}`}
                    >
                      {c.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {c.owner ? (
                      <span>
                        {c.owner.name}
                        {c.owner.email && (
                          <span className="block text-xs text-muted-foreground">
                            {c.owner.email}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">No owner</span>
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums">{c.members}</TableCell>
                  <TableCell className="tabular-nums">
                    {c.activeProperties} active / {c.properties}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Edit company"
                        aria-label={`Edit ${c.name}`}
                        onClick={() =>
                          setForm({
                            id: c.id,
                            name: c.name,
                            type: (c.type in TYPES ? c.type : "owner") as CompanyInput["type"],
                            status: (c.status in STATUS
                              ? c.status
                              : "active") as CompanyInput["status"],
                            email: c.email ?? "",
                            phone: c.phone ?? "",
                            website: c.website ?? "",
                            address: c.address ?? "",
                            city: c.city ?? "",
                            state: c.state ?? "",
                            zip_code: c.zip_code ?? "",
                          })
                        }
                      >
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Assign owner"
                        aria-label={`Assign owner of ${c.name}`}
                        onClick={() => setOwnerFor(c)}
                      >
                        <Crown />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Open as this company"
                        aria-label={`Open ${c.name}`}
                        onClick={() =>
                          void switchCompany(c.id).then(() =>
                            navigate({ to: "/admin/properties", search: {} }),
                          )
                        }
                      >
                        <LogIn />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={Boolean(form)} onOpenChange={(open) => !open && !saving && setForm(null)}>
        <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form?.id ? "Edit company" : "New company"}</DialogTitle>
            <DialogDescription>
              {form?.id
                ? "Update the company details."
                : "The company starts with the Admin, Manager and Adviser roles. Then assign its owner."}
            </DialogDescription>
          </DialogHeader>
          {form && (
            <form
              className="grid gap-4 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="company-name">Company name</Label>
                <Input
                  id="company-name"
                  required
                  maxLength={200}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company-type">Type</Label>
                <Select
                  value={form.type}
                  onValueChange={(v) => setForm({ ...form, type: v as CompanyInput["type"] })}
                >
                  <SelectTrigger id="company-type" className="h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(TYPES).map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="company-status">Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(v) => setForm({ ...form, status: v as CompanyInput["status"] })}
                >
                  <SelectTrigger id="company-status" className="h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="suspended">Suspended</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {(
                [
                  ["email", "Email", "email"],
                  ["phone", "Phone", "tel"],
                  ["website", "Website", "url"],
                  ["address", "Address", "text"],
                  ["city", "City", "text"],
                  ["state", "State", "text"],
                  ["zip_code", "ZIP code", "text"],
                ] as const
              ).map(([key, label, type]) => (
                <div key={key} className="space-y-2">
                  <Label htmlFor={`company-${key}`}>{label}</Label>
                  <Input
                    id={`company-${key}`}
                    type={type}
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  />
                </div>
              ))}
              {form.status === "suspended" && (
                <p className="text-sm text-destructive sm:col-span-2">
                  A suspended company's team loses access to the admin modules until you activate it
                  again.
                </p>
              )}
              <DialogFooter className="sm:col-span-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setForm(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  <Building2 /> {saving ? "Saving…" : form.id ? "Save company" : "Create company"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {ownerFor && <OwnerDialog company={ownerFor} onClose={() => setOwnerFor(null)} />}
    </div>
  );
}

function OwnerDialog({ company, onClose }: { company: Company; onClose: () => void }) {
  const qc = useQueryClient();
  const search = useServerFn(searchCompanyOwners);
  const assign = useServerFn(setCompanyOwner);
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const results = useQuery({
    queryKey: ["companies", "owners", submitted],
    queryFn: () => search({ data: { query: submitted } }),
    enabled: submitted.length >= 2,
  });
  const chosen = results.data?.find((u) => u.id === picked);

  async function confirm() {
    if (!picked) return;
    setSaving(true);
    try {
      await assign({ data: { companyId: company.id, userId: picked } });
      toast.success(`${chosen?.name ?? "The user"} is now the owner of ${company.name}.`);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["companies"] }),
        qc.invalidateQueries({ queryKey: ["access"] }),
      ]);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't assign the owner.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-lg">
        <DialogHeader>
          <DialogTitle>Assign owner</DialogTitle>
          <DialogDescription>
            The owner becomes the Admin of <strong>{company.name}</strong>: they can publish and
            manage this company's properties, clients and team, and nothing from other companies.
            The user needs an account first (they can sign up at /register).
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setPicked(null);
            setSubmitted(query.trim());
          }}
        >
          <Input
            aria-label="Search user"
            placeholder="Name or email"
            className="h-11"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button
            type="submit"
            variant="outline"
            className="h-11"
            disabled={query.trim().length < 2}
          >
            <Search /> Search
          </Button>
        </form>
        <div className="max-h-64 space-y-2 overflow-y-auto">
          {results.isFetching ? (
            <p className="text-sm text-muted-foreground">Searching…</p>
          ) : submitted.length >= 2 && !results.data?.length ? (
            <p className="text-sm text-muted-foreground">No users found.</p>
          ) : (
            results.data?.map((u) => {
              const elsewhere = u.company && u.company !== company.name;
              return (
                <label
                  key={u.id}
                  className={`flex items-center gap-3 rounded-md border p-3 text-sm ${picked === u.id ? "border-primary bg-primary/5" : "border-border"} ${elsewhere ? "opacity-50" : "cursor-pointer"}`}
                >
                  <input
                    type="radio"
                    name="owner"
                    value={u.id}
                    disabled={Boolean(elsewhere)}
                    checked={picked === u.id}
                    onChange={() => setPicked(u.id)}
                  />
                  <span className="min-w-0">
                    <span className="block font-medium">{u.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {u.email}
                      {u.company ? ` · ${elsewhere ? "Member of" : "Already in"} ${u.company}` : ""}
                    </span>
                  </span>
                </label>
              );
            })
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" disabled={!picked || saving} onClick={() => void confirm()}>
            <Crown /> {saving ? "Saving…" : "Make owner"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
