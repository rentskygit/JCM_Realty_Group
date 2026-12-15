import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import PhoneInput from "react-phone-number-input";
import { Plus, Pencil, Search, ChevronLeft, ChevronRight, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import { ModuleCheckboxes } from "@/components/admin/ModuleCheckboxes";
import { accessUsersQuery } from "@/lib/access-query";
import { saveAccessUser } from "@/lib/access.functions";
import { effectiveModules } from "@/lib/module-access";
import { userInput, type UserInput } from "@/lib/access-validation";
import { useAuth } from "@/hooks/useAuth";
import { CompanyCell } from "@/components/admin/CompanySwitcher";
import { useSwitchCompany } from "@/hooks/useCompany";
import { formatPhone } from "@/lib/phone";

type UserFilters = {
  search: string;
  role: string;
  permissions: "all" | "role" | "custom";
  module: string;
};
const NO_FILTERS: UserFilters = { search: "", role: "all", permissions: "all", module: "all" };

// Un solo rol por usuario: si quedara alguno con varios, se toma el de mayor nivel.
const ROLE_PRIORITY = ["super_admin", "admin", "manager", "adviser"];
function primaryRole(roles: string[]) {
  return (
    ROLE_PRIORITY.find((r) => roles.includes(r)) ??
    roles.find((r) => r !== "client") ??
    roles[0] ??
    "client"
  );
}

export function UsersPage() {
  const { data } = useSuspenseQuery(accessUsersQuery);
  const { user: actor, isAdmin, isSuperAdmin, refreshProfile } = useAuth();
  const qc = useQueryClient();
  const switchCompany = useSwitchCompany();
  const save = useServerFn(saveAccessUser);
  const [draft, setDraft] = useState<UserFilters>(NO_FILTERS);
  const [applied, setApplied] = useState<UserFilters>(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<UserInput | null>(null);
  const [initialRoles, setInitialRoles] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const activeKeys = data.modules.filter((m) => m.is_active).map((m) => m.key);
  const existing = data.users.find((u) => u.id === form?.id);
  // Roles belong to a company: in "All companies" each user is matched with their own company's.
  function fromRoles(roles: string[], legacy = false, companyId: string | null = null) {
    if (roles.includes("super_admin")) return activeKeys;
    const sameCompany = (id: string | null) => !data.allCompanies || id === companyId;
    const activeRoles = roles.filter((slug) =>
      data.roles.some(
        (role) => role.slug === slug && role.is_active && sameCompany(role.company_id),
      ),
    );
    return [
      ...new Set([
        ...data.roleModules
          .filter((rm) => activeRoles.includes(rm.role) && sameCompany(rm.company_id))
          .map((rm) => rm.module_key),
        ...(legacy ? ["showings_all"] : []),
      ]),
    ].filter((key) => activeKeys.includes(key));
  }
  const roleModules = fromRoles(
    form?.roles.length ? form.roles : ["client"],
    Boolean(existing?.can_view_all_showings),
  );
  const rolesChanged = form
    ? [...form.roles].sort().join(",") !== [...initialRoles].sort().join(",")
    : false;
  const term = applied.search.trim().toLowerCase();
  const filtered = data.users.filter((u) => {
    if (term && ![u.name, u.email, u.phone].some((v) => v?.toLowerCase().includes(term)))
      return false;
    if (applied.role !== "all" && !u.roles.includes(applied.role)) return false;
    if (applied.permissions === "custom" && !u.overrides.length) return false;
    if (applied.permissions === "role" && u.overrides.length) return false;
    if (applied.module !== "all") {
      const access = u.roles.includes("super_admin")
        ? activeKeys
        : effectiveModules(
            fromRoles(u.roles, Boolean(u.can_view_all_showings), u.company_id),
            u.overrides,
            activeKeys,
          );
      if (!access.includes(applied.module)) return false;
    }
    return true;
  });
  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  const currentPage = Math.min(page, pages);
  async function refresh() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["access-users"] }),
      qc.invalidateQueries({ queryKey: ["access-roles"] }),
      refreshProfile(),
    ]);
  }
  async function submit() {
    if (!form) return;
    const parsed = userInput.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await save({ data: parsed.data });
      setForm(null);
      toast.success("User saved");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save user");
      await qc.invalidateQueries({ queryKey: ["access-users"] });
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl">Users</h1>
        <Button
          onClick={() => {
            setError("");
            setInitialRoles(["client"]);
            setForm({
              name: "",
              email: "",
              phone: "",
              password: "",
              confirm: "",
              roles: ["client"],
              modules: fromRoles(["client"]),
            });
          }}
        >
          <Plus />
          New user
        </Button>
      </div>
      <form
        className="mt-7 border-y border-border py-6"
        onSubmit={(e) => {
          e.preventDefault();
          setApplied(draft);
          setPage(1);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="space-y-2">
            <Label htmlFor="users-search">Search</Label>
            <div className="relative">
              <Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" />
              <Input
                id="users-search"
                placeholder="Name, email or phone"
                className="h-11 pl-9"
                maxLength={100}
                value={draft.search}
                onChange={(e) => setDraft({ ...draft, search: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="users-role">Role</Label>
            <Select value={draft.role} onValueChange={(role) => setDraft({ ...draft, role })}>
              <SelectTrigger id="users-role" className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All roles</SelectItem>
                {/* Con "All companies" cada compañía trae sus roles: se muestra cada rol una sola vez */}
                {data.roles
                  .filter((r, i, all) => all.findIndex((x) => x.slug === r.slug) === i)
                  .map((r) => (
                    <SelectItem key={r.slug} value={r.slug}>
                      {r.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="users-permissions">Permissions</Label>
            <Select
              value={draft.permissions}
              onValueChange={(v) =>
                setDraft({ ...draft, permissions: v as UserFilters["permissions"] })
              }
            >
              <SelectTrigger id="users-permissions" className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="role">Same as their role</SelectItem>
                <SelectItem value="custom">With individual changes</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="users-module">Has access to</Label>
            <Select value={draft.module} onValueChange={(module) => setDraft({ ...draft, module })}>
              <SelectTrigger id="users-module" className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any module</SelectItem>
                {data.modules.map((m) => (
                  <SelectItem key={m.key} value={m.key}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="mt-5 flex gap-3">
          <Button type="submit">
            <Search /> Filter
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setDraft(NO_FILTERS);
              setApplied(NO_FILTERS);
              setPage(1);
            }}
          >
            <X /> Clear
          </Button>
        </div>
      </form>
      <div className="mt-5 overflow-x-auto border-y border-border">
        <Table className="min-w-[680px]">
          <TableHeader>
            <TableRow>
              {[
                ...(data.allCompanies ? ["Company"] : []),
                "User",
                "Email",
                "Phone",
                "Role",
                "Actions",
              ].map((label) => (
                <TableHead key={label}>{label}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.slice((currentPage - 1) * 20, currentPage * 20).map((user) => (
              <TableRow key={user.id}>
                {data.allCompanies && (
                  <TableCell>
                    <CompanyCell name={user.company_name} />
                  </TableCell>
                )}
                <TableCell>
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted font-semibold">
                      {(user.name || user.email || "U").charAt(0).toUpperCase()}
                    </span>
                    <span className="max-w-48 truncate">{user.name || "—"}</span>
                  </div>
                </TableCell>
                <TableCell>{user.email}</TableCell>
                <TableCell className="whitespace-nowrap">{formatPhone(user.phone)}</TableCell>
                <TableCell>
                  <div className="flex max-w-60 flex-wrap gap-1">
                    {user.roles.map((role) => (
                      <span
                        key={role}
                        className={`rounded-md px-2 py-1 text-xs ${role === "super_admin" ? "bg-copper/15 text-copper" : "bg-muted"}`}
                      >
                        {data.roles.find(
                          (r) =>
                            r.slug === role && (r.platform || r.company_id === user.company_id),
                        )?.name ?? role}
                      </span>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Edit user"
                      aria-label={`Edit ${user.name || user.email}`}
                      onClick={() => {
                        // In "All companies", staff are edited inside their own company.
                        if (data.allCompanies && user.company_id) {
                          toast.info(
                            `Now viewing ${user.company_name ?? "the company"}. Open the user again to edit.`,
                          );
                          void switchCompany(user.company_id);
                          return;
                        }
                        setError("");
                        setInitialRoles(user.roles);
                        const role = primaryRole(user.roles);
                        setForm({
                          id: user.id,
                          name: user.name ?? "",
                          email: user.email ?? "",
                          phone: user.phone ?? "",
                          password: "",
                          confirm: "",
                          roles: [role],
                          modules: effectiveModules(
                            fromRoles([role], Boolean(user.can_view_all_showings)),
                            user.overrides,
                            activeKeys,
                          ),
                        });
                      }}
                    >
                      <Pencil />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {!filtered.length && (
              <TableRow>
                <TableCell
                  colSpan={data.allCompanies ? 6 : 5}
                  className="py-12 text-center text-muted-foreground"
                >
                  No users found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
        <span>{filtered.length} users</span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous page"
            disabled={currentPage <= 1}
            onClick={() => setPage(currentPage - 1)}
          >
            <ChevronLeft />
          </Button>
          <span>
            {currentPage} / {pages}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next page"
            disabled={currentPage >= pages}
            onClick={() => setPage(currentPage + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      <Dialog
        open={Boolean(form)}
        onOpenChange={(open) => {
          if (!open && !busy) setForm(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{form?.id ? "Edit user" : "New user"}</DialogTitle>
            <DialogDescription>{form?.id ? form.email : "Account details"}</DialogDescription>
          </DialogHeader>
          {form && (
            <form
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="user-name">Full name</Label>
                  <Input
                    id="user-name"
                    required
                    maxLength={100}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="user-email">Email</Label>
                  <Input
                    id="user-email"
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="user-phone">Phone</Label>
                <PhoneInput
                  id="user-phone"
                  defaultCountry="US"
                  value={form.phone}
                  onChange={(phone) => setForm({ ...form, phone: phone || "" })}
                />
              </div>
              {!form.id && (
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="user-password">Password</Label>
                    <Input
                      id="user-password"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="user-confirm">Confirm password</Label>
                    <Input
                      id="user-confirm"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={form.confirm}
                      onChange={(e) => setForm({ ...form, confirm: e.target.value })}
                    />
                  </div>
                </div>
              )}
              <fieldset className="space-y-3">
                <legend className="mb-1 text-sm font-semibold">Role</legend>
                <p className="mb-3 text-xs text-muted-foreground">
                  A user has only one role. Choosing a role replaces the previous one and checks
                  that role's permissions below.
                </p>
                <RadioGroup
                  value={form.roles[0] ?? "client"}
                  onValueChange={(slug) =>
                    setForm({
                      ...form,
                      roles: [slug],
                      // Los permisos vienen del rol elegido (se pueden ajustar abajo).
                      modules: fromRoles([slug], Boolean(existing?.can_view_all_showings)),
                    })
                  }
                  className="grid gap-2 sm:grid-cols-2"
                >
                  {data.roles
                    .filter((r) => r.is_active || form.roles.includes(r.slug))
                    // Staff roles need a company: in "All companies" only platform roles are offered.
                    .filter((r) => !data.allCompanies || r.platform)
                    .map((role) => {
                      const selfLocked =
                        form.id === actor?.id &&
                        initialRoles.some((r) => ["admin", "super_admin"].includes(r));
                      const disabled =
                        !role.is_active ||
                        // Super Admin is only assigned directly in the database.
                        (role.slug === "super_admin" && !form.roles.includes("super_admin")) ||
                        (role.slug === "admin" && !isAdmin) ||
                        (selfLocked && !form.roles.includes(role.slug));
                      return (
                        <Label
                          key={role.slug}
                          htmlFor={`user-role-${role.slug}`}
                          className={`flex items-center gap-3 rounded-md border p-3 font-normal ${form.roles.includes(role.slug) ? "border-primary bg-primary/5" : "border-border"} ${disabled ? "opacity-50" : "cursor-pointer"}`}
                        >
                          <RadioGroupItem
                            id={`user-role-${role.slug}`}
                            value={role.slug}
                            disabled={disabled}
                          />
                          {role.name}
                          {!role.is_active && " (Inactive)"}
                        </Label>
                      );
                    })}
                </RadioGroup>
              </fieldset>
              {rolesChanged && (
                <p
                  role="status"
                  className="rounded-md border border-copper/30 bg-copper/10 p-3 text-sm"
                >
                  The default permissions of the selected roles were checked below. You can uncheck
                  any of them before saving. Users with no selected roles receive Client.
                </p>
              )}
              <ModuleCheckboxes
                modules={data.modules}
                value={form.modules}
                fromRoles={roleModules}
                disabled={busy}
                onChange={(modules) => setForm({ ...form, modules })}
                fullAccess={form.roles.includes("super_admin")}
                canGrantSensitive={isAdmin}
              />
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  type="button"
                  disabled={busy}
                  onClick={() => setForm(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? "Saving…" : "Save user"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
