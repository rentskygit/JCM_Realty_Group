import { useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import PhoneInput from "react-phone-number-input";
import {
  Building2,
  Check,
  ChevronsUpDown,
  Crown,
  Eye,
  LogIn,
  Pencil,
  Plus,
  Search,
  UserRound,
} from "lucide-react";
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PartnerRequestsPanel } from "@/components/admin/PartnerRequestsPanel";
import { listPartnerInquiries } from "@/lib/partners.functions";
import { listCompanies, listOwnerCandidates, saveCompany } from "@/lib/companies.functions";
import {
  COMPANY_STATUSES,
  COMPANY_TYPES,
  companyFormErrors,
  phoneDigits,
  EMPTY_COMPANY,
  type CompanyForm,
  type CompanyFormErrors,
} from "@/lib/company-form";
import { useSwitchCompany } from "@/hooks/useCompany";
import { formatPhone } from "@/lib/phone";

type Company = Awaited<ReturnType<typeof listCompanies>>[number];
type Candidate = Awaited<ReturnType<typeof listOwnerCandidates>>[number];

export const COMPANY_STATUS_STYLE: Record<string, string> = {
  active: "border-success/30 bg-success/10 text-success",
  pending: "border-warning-border bg-warning text-warning-foreground",
  suspended: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function toForm(c: Company): CompanyForm {
  return {
    id: c.id,
    name: c.name,
    type: (c.type in COMPANY_TYPES ? c.type : "owner") as CompanyForm["type"],
    status: (c.status in COMPANY_STATUSES ? c.status : "active") as CompanyForm["status"],
    ownerId: c.owner?.id ?? null,
    email: c.email ?? "",
    phone: c.phone ?? "",
    website: c.website ?? "",
    address: c.address ?? "",
    city: c.city ?? "",
    state: c.state ?? "",
    zip_code: c.zip_code ?? "",
  };
}

// Super Admin: crear empresas (con su dueño), editarlas y abrir su ficha.
export function CompaniesPage() {
  const navigate = useNavigate();
  const switchCompany = useSwitchCompany();
  const load = useServerFn(listCompanies);
  const companies = useQuery({ queryKey: ["companies", "list"], queryFn: () => load() });
  const loadRequests = useServerFn(listPartnerInquiries);
  const requests = useQuery({
    queryKey: ["partner-requests"],
    queryFn: () => loadRequests(),
    retry: false,
  });
  const newRequests = (requests.data ?? []).filter((r) => r.status === "new").length;
  const [form, setForm] = useState<CompanyForm | null>(null);
  const [filter, setFilter] = useState("");

  const term = filter.trim().toLowerCase();
  const rows = (companies.data ?? []).filter((c) =>
    [c.name, c.email, c.owner?.name, c.owner?.email].some((v) => v?.toLowerCase().includes(term)),
  );

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl">Companies</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Partner companies publish their properties and approve the applications JCM sends them.
            JCM&apos;s team works every client. Each company only sees its own properties.
          </p>
        </div>
        <Button onClick={() => setForm(EMPTY_COMPANY)}>
          <Plus /> New company
        </Button>
      </div>

      <Tabs defaultValue="companies" className="mt-6">
        <TabsList>
          <TabsTrigger value="companies" className="px-4">
            Companies
          </TabsTrigger>
          <TabsTrigger value="requests" className="gap-2 px-4">
            Requests
            {newRequests > 0 && (
              <span className="rounded-full bg-copper px-2 text-xs font-semibold text-white">
                {newRequests}
              </span>
            )}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="requests" className="mt-5">
          <PartnerRequestsPanel />
        </TabsContent>
        <TabsContent value="companies" className="mt-0">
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
                  {["Company", "Type", "Status", "Owner", "Team", "Properties", "Actions"].map(
                    (h) => (
                      <TableHead key={h}>{h}</TableHead>
                    ),
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {companies.isPending ? (
                  <MessageRow>Loading companies…</MessageRow>
                ) : companies.error ? (
                  <MessageRow error>
                    {companies.error instanceof Error
                      ? companies.error.message
                      : "Couldn't load companies."}
                  </MessageRow>
                ) : !rows.length ? (
                  <MessageRow>No companies found.</MessageRow>
                ) : (
                  rows.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>
                        <p className="font-medium">
                          {c.name}
                          {c.is_operator && (
                            <Badge variant="outline" className="ml-2 align-middle">
                              Operator
                            </Badge>
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {[c.email, c.phone ? formatPhone(c.phone) : null]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </p>
                      </TableCell>
                      <TableCell>
                        {COMPANY_TYPES[c.type as keyof typeof COMPANY_TYPES] ?? c.type}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={`capitalize ${COMPANY_STATUS_STYLE[c.status] ?? ""}`}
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
                          <Button asChild variant="ghost" size="icon" title="View company">
                            <Link
                              to="/admin/companies/$id"
                              params={{ id: c.id }}
                              aria-label={`View ${c.name}`}
                            >
                              <Eye />
                            </Link>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Edit company"
                            aria-label={`Edit ${c.name}`}
                            onClick={() => setForm(toForm(c))}
                          >
                            <Pencil />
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
        </TabsContent>
      </Tabs>

      {form && <CompanyDialog initial={form} onClose={() => setForm(null)} />}
    </div>
  );
}

function MessageRow({ children, error }: { children: ReactNode; error?: boolean }) {
  return (
    <TableRow>
      <TableCell
        colSpan={7}
        className={`py-10 text-center ${error ? "text-destructive" : "text-muted-foreground"}`}
      >
        {children}
      </TableCell>
    </TableRow>
  );
}

export function CompanyDialog({
  initial,
  onClose,
  onSaved,
}: {
  initial: CompanyForm;
  onClose: () => void;
  onSaved?: (id: string) => void | Promise<void>;
}) {
  const qc = useQueryClient();
  const save = useServerFn(saveCompany);
  const [form, setForm] = useState<CompanyForm>(initial);
  const [touched, setTouched] = useState<Partial<Record<keyof CompanyForm, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const errors = useMemo(() => companyFormErrors(form), [form]);
  const show = (key: keyof CompanyForm) => (submitted || touched[key] ? errors[key] : undefined);
  const set = <K extends keyof CompanyForm>(key: K, value: CompanyForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const blur = (key: keyof CompanyForm) => () => setTouched((t) => ({ ...t, [key]: true }));

  async function submit() {
    setSubmitted(true);
    if (Object.keys(errors).length) {
      toast.error("Check the highlighted fields.");
      return;
    }
    setSaving(true);
    try {
      const saved = await save({ data: form });
      await onSaved?.(saved.id);
      toast.success(form.id ? "Company updated" : "Company created");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["companies"] }),
        qc.invalidateQueries({ queryKey: ["company-context"] }),
        qc.invalidateQueries({ queryKey: ["access"] }),
      ]);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the company.");
    } finally {
      setSaving(false);
    }
  }

  const text = (
    key: "name" | "email" | "website" | "address" | "city" | "state" | "zip_code",
    label: string,
    props: ComponentProps<typeof Input> = {},
  ) => (
    <Field
      id={`company-${key}`}
      label={label}
      error={show(key)}
      className={key === "name" || key === "address" ? "sm:col-span-2" : ""}
    >
      <Input
        id={`company-${key}`}
        className="h-11"
        value={form[key]}
        aria-invalid={Boolean(show(key))}
        aria-describedby={show(key) ? `company-${key}-error` : undefined}
        onChange={(e) => set(key, e.target.value)}
        onBlur={blur(key)}
        {...props}
      />
    </Field>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{form.id ? "Edit company" : "New company"}</DialogTitle>
          <DialogDescription>
            The owner becomes the Admin of the company: they publish its properties and approve the
            applications JCM sends them.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {text("name", "Company name", { maxLength: 200, autoComplete: "organization" })}
          <Field id="company-type" label="Type" error={show("type")}>
            <Select value={form.type} onValueChange={(v) => set("type", v as CompanyForm["type"])}>
              <SelectTrigger id="company-type" className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(COMPANY_TYPES).map(([k, v]) => (
                  <SelectItem key={k} value={k}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="company-status" label="Status" error={show("status")}>
            <Select
              value={form.status}
              onValueChange={(v) => set("status", v as CompanyForm["status"])}
            >
              <SelectTrigger id="company-status" className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(COMPANY_STATUSES).map(([k, v]) => (
                  <SelectItem key={k} value={k}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field
            id="company-owner"
            label="Owner"
            error={show("ownerId")}
            className="sm:col-span-2"
            hint={
              form.id
                ? "Changing the owner keeps the previous one in the team as Admin."
                : undefined
            }
          >
            <OwnerPicker
              companyId={form.id}
              value={form.ownerId}
              invalid={Boolean(show("ownerId"))}
              onChange={(id) => {
                set("ownerId", id);
                setTouched((t) => ({ ...t, ownerId: true }));
              }}
            />
          </Field>
          {text("email", "Email", { type: "email", maxLength: 254, autoComplete: "email" })}
          <Field id="company-phone" label="Phone" error={show("phone")}>
            <PhoneInput
              id="company-phone"
              defaultCountry="US"
              international={false}
              value={form.phone || undefined}
              aria-invalid={Boolean(show("phone"))}
              onChange={(v) => {
                // Máximo 10 dígitos sin el indicativo del país
                if (v && phoneDigits(v) > 10) return;
                set("phone", v ?? "");
              }}
              onBlur={blur("phone")}
            />
          </Field>
          {text("website", "Website (optional)", {
            maxLength: 300,
            placeholder: "example.com",
            inputMode: "url",
          })}
          {text("address", "Address", { maxLength: 200, autoComplete: "street-address" })}
          {text("city", "City", { maxLength: 100 })}
          <div className="grid grid-cols-2 gap-4">
            {text("state", "State", { maxLength: 50 })}
            {text("zip_code", "ZIP code", {
              maxLength: 10,
              inputMode: "numeric",
              autoComplete: "postal-code",
            })}
          </div>
          {form.status === "suspended" && (
            <p className="text-sm text-destructive sm:col-span-2">
              A suspended company&apos;s team loses access to the admin modules until you activate
              it again.
            </p>
          )}
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              <Building2 /> {saving ? "Saving…" : form.id ? "Save company" : "Create company"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  id,
  label,
  error,
  hint,
  className = "",
  children,
}: {
  id: string;
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`min-w-0 space-y-2 ${className}`}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

// Selector con todos los usuarios registrados e indicativo de su empresa.
function OwnerPicker({
  companyId,
  value,
  invalid,
  onChange,
}: {
  companyId: string | null;
  value: string | null;
  invalid: boolean;
  onChange: (id: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const load = useServerFn(listOwnerCandidates);
  const users = useQuery({
    queryKey: ["companies", "owner-candidates"],
    queryFn: () => load(),
    staleTime: 60_000,
  });
  const selected = users.data?.find((u) => u.id === value);

  const tag = (u: Candidate) => {
    if (!u.companyId) return null;
    if (u.companyId === companyId)
      return (
        <Badge variant="outline" className="border-success/30 bg-success/10 text-success">
          {u.isOwner ? "Owner of this company" : "In this company"}
        </Badge>
      );
    return (
      <Badge variant="outline" className="text-muted-foreground">
        {u.isOwner ? "Owner" : (u.roleName ?? "Member")} · {u.companyName}
      </Badge>
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id="company-owner"
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid}
          className={`h-auto min-h-11 w-full justify-between gap-2 font-normal ${invalid ? "border-destructive" : ""}`}
        >
          {selected ? (
            <span className="flex min-w-0 flex-wrap items-center gap-2 text-left">
              <UserRound className="size-4 shrink-0" />
              <span className="truncate">
                {selected.name}
                {selected.email && (
                  <span className="text-muted-foreground"> · {selected.email}</span>
                )}
              </span>
              {tag(selected)}
            </span>
          ) : (
            <span className="text-muted-foreground">
              {users.isPending ? "Loading users…" : "Select a registered user"}
            </span>
          )}
          <ChevronsUpDown className="shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-72 p-0">
        <Command>
          <CommandInput placeholder="Search by name or email…" />
          <CommandList>
            <CommandEmpty>{users.error ? "Couldn't load users." : "No user found."}</CommandEmpty>
            <CommandGroup>
              {(users.data ?? []).map((u) => {
                const elsewhere = Boolean(u.companyId && u.companyId !== companyId);
                return (
                  <CommandItem
                    key={u.id}
                    value={`${u.name} ${u.email ?? ""} ${u.id}`}
                    disabled={elsewhere}
                    onSelect={() => {
                      onChange(u.id);
                      setOpen(false);
                    }}
                    className="flex-wrap"
                  >
                    {u.isOwner ? <Crown className="text-warning-foreground" /> : <UserRound />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{u.name}</span>
                      {u.email && (
                        <span className="block truncate text-xs text-muted-foreground">
                          {u.email}
                        </span>
                      )}
                      {elsewhere && (
                        <span className="block text-xs text-muted-foreground">
                          Already works at <strong>{u.companyName}</strong> as{" "}
                          <strong>{u.isOwner ? "Owner" : (u.roleName ?? "member")}</strong>.
                        </span>
                      )}
                    </span>
                    {tag(u)}
                    {value === u.id && <Check className="ml-1" />}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
        <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
          Users who belong to another company can&apos;t be selected.
        </p>
      </PopoverContent>
    </Popover>
  );
}
