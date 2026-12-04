import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import PhoneInput from "react-phone-number-input";
import { Plus, Pencil, Trash2, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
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
import { saveAccessUser, deleteAccessUser } from "@/lib/access.functions";
import { effectiveModules } from "@/lib/module-access";
import { userInput, type UserInput } from "@/lib/access-validation";
import { useAuth } from "@/hooks/useAuth";

export function UsersPage() {
  const { data } = useSuspenseQuery(accessUsersQuery);
  const { user: actor, isAdmin, isSuperAdmin, refreshProfile } = useAuth();
  const qc = useQueryClient();
  const save = useServerFn(saveAccessUser);
  const remove = useServerFn(deleteAccessUser);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<UserInput | null>(null);
  const [initialRoles, setInitialRoles] = useState<string[]>([]);
  const [deleting, setDeleting] = useState<(typeof data.users)[number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const activeKeys = data.modules.filter((m) => m.is_active).map((m) => m.key);
  const existing = data.users.find((u) => u.id === form?.id);
  function fromRoles(roles: string[], legacy = false) {
    if (roles.includes("super_admin")) return activeKeys;
    const activeRoles = roles.filter((slug) =>
      data.roles.some((role) => role.slug === slug && role.is_active),
    );
    return [
      ...new Set([
        ...data.roleModules
          .filter((rm) => activeRoles.includes(rm.role))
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
  const filtered = data.users.filter((u) =>
    [u.name, u.email].some((value) => value?.toLowerCase().includes(search.trim().toLowerCase())),
  );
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
      <div className="relative mt-7 max-w-md">
        <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
        <Input
          aria-label="Search users by name or email"
          placeholder="Search name or email"
          className="pl-9"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </div>
      <div className="mt-5 overflow-x-auto border-y border-border">
        <Table className="min-w-[680px]">
          <TableHeader>
            <TableRow>
              {["User", "Email", "Phone", "Roles", "Actions"].map((label) => (
                <TableHead key={label}>{label}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.slice((currentPage - 1) * 20, currentPage * 20).map((user) => (
              <TableRow key={user.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted font-semibold">
                      {(user.name || user.email || "U").charAt(0).toUpperCase()}
                    </span>
                    <span className="max-w-48 truncate">{user.name || "—"}</span>
                  </div>
                </TableCell>
                <TableCell>{user.email}</TableCell>
                <TableCell>{user.phone || "—"}</TableCell>
                <TableCell>
                  <div className="flex max-w-60 flex-wrap gap-1">
                    {user.roles.map((role) => (
                      <span
                        key={role}
                        className={`rounded-md px-2 py-1 text-xs ${role === "super_admin" ? "bg-copper/15 text-copper" : "bg-muted"}`}
                      >
                        {data.roles.find((r) => r.slug === role)?.name ?? role}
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
                        setError("");
                        setInitialRoles(user.roles);
                        setForm({
                          id: user.id,
                          name: user.name ?? "",
                          email: user.email ?? "",
                          phone: user.phone ?? "",
                          password: "",
                          confirm: "",
                          roles: user.roles,
                          modules: effectiveModules(
                            fromRoles(user.roles, Boolean(user.can_view_all_showings)),
                            user.overrides,
                            activeKeys,
                          ),
                        });
                      }}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title={actor?.id === user.id ? "You cannot delete yourself" : "Delete user"}
                      aria-label={`Delete ${user.name || user.email}`}
                      className="text-destructive"
                      disabled={actor?.id === user.id}
                      onClick={() => setDeleting(user)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {!filtered.length && (
              <TableRow>
                <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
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
                <legend className="mb-3 text-sm font-semibold">Roles</legend>
                {data.roles
                  .filter((r) => r.is_active || form.roles.includes(r.slug))
                  .map((role) => (
                    <div className="flex gap-3" key={role.slug}>
                      <Checkbox
                        id={`user-role-${role.slug}`}
                        checked={form.roles.includes(role.slug)}
                        disabled={
                          !role.is_active ||
                          (role.slug === "super_admin" && !isSuperAdmin) ||
                          (role.slug === "admin" && !isAdmin) ||
                          (form.id === actor?.id &&
                            initialRoles.includes(role.slug) &&
                            ["admin", "super_admin"].includes(role.slug))
                        }
                        onCheckedChange={(checked) => {
                          const roles = checked
                            ? [...form.roles, role.slug]
                            : form.roles.filter((r) => r !== role.slug);
                          // Al agregar un rol se marcan sus permisos por defecto; al quitarlo se
                          // desmarcan los que solo venían de ese rol. Lo demás que elegiste se respeta.
                          const legacy = Boolean(existing?.can_view_all_showings);
                          const before = fromRoles(
                            form.roles.length ? form.roles : ["client"],
                            legacy,
                          );
                          const after = fromRoles(roles.length ? roles : ["client"], legacy);
                          const modules = [
                            ...new Set([
                              ...form.modules.filter(
                                (key) => !before.includes(key) || after.includes(key),
                              ),
                              ...after.filter((key) => !before.includes(key)),
                            ]),
                          ];
                          setForm({ ...form, roles, modules });
                        }}
                      />
                      <Label htmlFor={`user-role-${role.slug}`}>
                        {role.name}
                        {!role.is_active && " (Inactive)"}
                      </Label>
                    </div>
                  ))}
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
      <AlertDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open && !busy) setDeleting(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>Delete {deleting?.name || deleting?.email}?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently removes the account. Qualifications, applications or showings block
            deletion. Assigned clients will be unassigned.
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={async () => {
                if (!deleting) return;
                setBusy(true);
                try {
                  await remove({ data: { id: deleting.id } });
                  setDeleting(null);
                  toast.success("User deleted");
                  await refresh();
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Couldn't delete user");
                  await qc.invalidateQueries({ queryKey: ["access-users"] });
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Deleting…" : "Delete user"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
