import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { accessRolesQuery } from "@/lib/access-query";
import { saveAccessRole, deleteAccessRole } from "@/lib/access.functions";
import { roleSlug } from "@/lib/module-access";
import { roleInput, type RoleInput } from "@/lib/access-validation";
import { useAuth } from "@/hooks/useAuth";
import { CompanyCell } from "@/components/admin/CompanySwitcher";

export function RolesPage() {
  const { data } = useSuspenseQuery(accessRolesQuery);
  const qc = useQueryClient();
  const { isAdmin, refreshProfile } = useAuth();
  const save = useServerFn(saveAccessRole);
  const remove = useServerFn(deleteAccessRole);
  const [form, setForm] = useState<RoleInput | null>(null);
  const [deleting, setDeleting] = useState<(typeof data.roles)[number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function refresh() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["access-roles"] }),
      qc.invalidateQueries({ queryKey: ["access-users"] }),
      refreshProfile(),
    ]);
  }
  async function submit() {
    if (!form) return;
    const parsed = roleInput.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await save({ data: parsed.data });
      setForm(null);
      toast.success("Role saved");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save role");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl">Roles & Permissions</h1>
        <Button
          disabled={data.allCompanies}
          title={
            data.allCompanies
              ? "Select a company in the top selector to manage its roles"
              : undefined
          }
          onClick={() => {
            setError("");
            setForm({
              slug: "",
              name: "",
              description: "",
              active: true,
              modules: [],
              create: true,
            });
          }}
        >
          <Plus />
          New role
        </Button>
      </div>
      {data.allCompanies && (
        <p className="mt-4 text-sm text-muted-foreground">
          You are viewing the roles of every company. Select a company in the top selector to create
          or edit its roles.
        </p>
      )}
      <div className="mt-7 overflow-x-auto border-y border-border">
        <Table className="min-w-[760px]">
          <TableHeader>
            <TableRow>
              {[
                ...(data.allCompanies ? ["Company"] : []),
                "Role",
                "Slug",
                "Description",
                "Users",
                "Modules",
                "Status",
                "Actions",
              ].map((label) => (
                <TableHead key={label}>{label}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.roles.map((role) => (
              <TableRow key={`${role.company_id ?? "platform"}-${role.slug}`}>
                {data.allCompanies && (
                  <TableCell>
                    <CompanyCell name={role.platform ? "Platform" : role.company_name} />
                  </TableCell>
                )}
                <TableCell className="font-medium">
                  {role.name}
                  {role.is_system && (
                    <span className="ml-2 rounded-md bg-muted px-2 py-1 text-xs">System</span>
                  )}
                </TableCell>
                <TableCell className="font-mono text-xs">{role.slug}</TableCell>
                <TableCell className="max-w-64 whitespace-normal text-sm text-muted-foreground">
                  {role.description || "—"}
                </TableCell>
                <TableCell>{role.users_count}</TableCell>
                <TableCell>
                  {role.slug === "super_admin"
                    ? "Full access"
                    : data.roleModules.filter(
                        (rm) => rm.role === role.slug && rm.company_id === role.company_id,
                      ).length}
                </TableCell>
                <TableCell>
                  <span className={role.is_active ? "text-success" : "text-muted-foreground"}>
                    {role.is_active ? "Active" : "Inactive"}
                  </span>
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      title={role.platform ? "Platform roles cannot be edited" : "Edit role"}
                      aria-label={`Edit ${role.name}`}
                      disabled={role.platform || data.allCompanies}
                      onClick={() => {
                        setError("");
                        setForm({
                          slug: role.slug,
                          name: role.name,
                          description: role.description ?? "",
                          active: role.is_active,
                          create: false,
                          modules: data.roleModules
                            .filter(
                              (rm) => rm.role === role.slug && rm.company_id === role.company_id,
                            )
                            .map((rm) => rm.module_key),
                        });
                      }}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title={role.is_system ? "System roles cannot be deleted" : "Delete role"}
                      aria-label={`Delete ${role.name}`}
                      disabled={role.is_system || role.platform || data.allCompanies}
                      className="text-destructive"
                      onClick={() => setDeleting(role)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Dialog
        open={Boolean(form)}
        onOpenChange={(open) => {
          if (!open && !busy) setForm(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{form?.create ? "New role" : "Edit role"}</DialogTitle>
            <DialogDescription>{form?.slug || "Role details"}</DialogDescription>
          </DialogHeader>
          {form && (
            <form
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="role-name">Name</Label>
                <Input
                  id="role-name"
                  value={form.name}
                  required
                  maxLength={100}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      name: e.target.value,
                      slug: form.create ? roleSlug(e.target.value) : form.slug,
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="role-slug">Slug</Label>
                <Input id="role-slug" className="font-mono" value={form.slug} readOnly />
              </div>
              <div className="space-y-2">
                <Label htmlFor="role-description">Description</Label>
                <Textarea
                  id="role-description"
                  value={form.description}
                  maxLength={2000}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="flex gap-2">
                <Checkbox
                  id="role-active"
                  checked={form.active}
                  onCheckedChange={(value) => setForm({ ...form, active: Boolean(value) })}
                />
                <Label htmlFor="role-active">Active</Label>
              </div>
              <ModuleCheckboxes
                modules={data.modules}
                value={form.modules}
                onChange={(modules) => setForm({ ...form, modules })}
                fullAccess={form.slug === "super_admin"}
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
                <Button disabled={busy} type="submit">
                  {busy ? "Saving…" : "Save role"}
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
          <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-sm text-muted-foreground">
              {deleting && deleting.users_count > 0 ? (
                <>
                  <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-destructive">
                    <strong>
                      {deleting.users_count}{" "}
                      {deleting.users_count === 1 ? "user has" : "users have"} this role.
                    </strong>{" "}
                    They will lose access to the admin panel and become <strong>clients</strong> of
                    this company. You can give them another role later in Users.
                  </p>
                  <ul className="max-h-32 list-disc overflow-auto pl-5">
                    {(deleting.user_names ?? []).map((name, i) => (
                      <li key={`${name}-${i}`}>{name}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>No users have this role.</p>
              )}
              <p>Their individual module changes will be cleared. This cannot be undone.</p>
            </div>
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
                  await remove({ data: { slug: deleting.slug } });
                  setDeleting(null);
                  toast.success("Role deleted");
                  await refresh();
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Couldn't delete role");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Deleting…" : "Delete role"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
