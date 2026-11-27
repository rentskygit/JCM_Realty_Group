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
      <div className="mt-7 overflow-x-auto border-y border-border">
        <Table className="min-w-[760px]">
          <TableHeader>
            <TableRow>
              {["Role", "Slug", "Description", "Users", "Modules", "Status", "Actions"].map(
                (label) => (
                  <TableHead key={label}>{label}</TableHead>
                ),
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.roles.map((role) => (
              <TableRow key={role.slug}>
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
                  {["admin", "super_admin"].includes(role.slug)
                    ? "Full access"
                    : data.roleModules.filter((rm) => rm.role === role.slug).length}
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
                      title="Edit role"
                      aria-label={`Edit ${role.name}`}
                      onClick={() => {
                        setError("");
                        setForm({
                          slug: role.slug,
                          name: role.name,
                          description: role.description ?? "",
                          active: role.is_active,
                          create: false,
                          modules: data.roleModules
                            .filter((rm) => rm.role === role.slug)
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
                      disabled={role.is_system}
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
                fullAccess={["admin", "super_admin"].includes(form.slug)}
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
          <AlertDialogDescription>
            {deleting?.users_count ?? 0} users have this role. It will be removed from them, their
            module exceptions will be cleared, and users left without roles will receive Client.
            This cannot be undone.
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
