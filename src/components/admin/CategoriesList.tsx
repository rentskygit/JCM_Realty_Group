import { useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from "@/components/ui/table";
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { adminCategoriesQuery, categoryRefreshKeys } from "@/lib/admin-categories-query";
import { deleteAdminCategory } from "@/lib/admin-categories.functions";
import { bootstrapIconClass } from "@/lib/icon-picker";
import { cn } from "@/lib/utils";
import { useAllCompanies } from "@/hooks/useCompany";
import { CompanyCell } from "@/components/admin/CompanySwitcher";

export function CategoriesList() {
  const { data: categories } = useSuspenseQuery(adminCategoriesQuery);
  const queryClient = useQueryClient();
  // Categorías compartidas (de JCM): la columna Company solo aparece si hubiera de varias compañías.
  const allCompanies = useAllCompanies() && categories.some((category) => category.company_name);
  const removeCategory = useServerFn(deleteAdminCategory);
  const [selected, setSelected] = useState<{ id: string; name: string } | null>(null);
  const deletion = useMutation({
    mutationFn: (id: string) => removeCategory({ data: { id } }),
    onSuccess: async () => {
      setSelected(null);
      toast.success("Category deleted");
      await Promise.all(categoryRefreshKeys.map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Couldn't delete this category."),
  });
  return <>
    <div className="flex flex-wrap items-center justify-between gap-4"><div><h1 className="text-3xl">Categories</h1><p className="mt-2 text-muted-foreground">Manage property categories</p></div><Button asChild><Link to="/admin/categories/new"><Plus />New category</Link></Button></div>
    <div className="mt-7 overflow-hidden rounded-lg border border-border bg-card">
      <Table className="min-w-[650px]"><TableHeader><TableRow>{[...(allCompanies ? ["Company"] : []), "Order", "Name", "Icon", "Properties count", "Status", "Actions"].map((title) => <TableHead key={title} className="px-4">{title}</TableHead>)}</TableRow></TableHeader><TableBody>
        {categories.map((category) => <TableRow key={category.id} className="hover:bg-muted">{allCompanies && <TableCell className="px-4"><CompanyCell name={category.company_name} /></TableCell>}<TableCell className="px-4 py-4">{category.sort_order ?? 0}</TableCell><TableCell className="px-4 font-medium">{category.name}</TableCell><TableCell className="px-4"><i aria-hidden="true" className={cn("bi text-xl", bootstrapIconClass(category.icon || "bi-house"))} /><span className="sr-only">{category.icon || "bi-house"}</span></TableCell><TableCell className="px-4">{category.properties_count}</TableCell><TableCell className="px-4"><span className={`inline-flex rounded-md px-2 py-1 text-xs font-medium ${category.is_active ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>{category.is_active ? "Active" : "Inactive"}</span></TableCell><TableCell className="px-4"><div className="flex gap-1"><Button asChild variant="ghost" size="icon"><Link to="/admin/categories/$id/edit" params={{ id: category.id }} title="Edit category" aria-label={`Edit ${category.name}`}><Pencil /></Link></Button><Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive/10 hover:text-destructive" title="Delete category" aria-label={`Delete ${category.name}`} onClick={() => setSelected({ id: category.id, name: category.name })}><Trash2 /></Button></div></TableCell></TableRow>)}
        {!categories.length && <TableRow><TableCell colSpan={allCompanies ? 7 : 6} className="py-16 text-center text-muted-foreground">No categories yet.</TableCell></TableRow>}
      </TableBody></Table>
    </div>
    <AlertDialog open={Boolean(selected)} onOpenChange={(open) => { if (!open && !deletion.isPending) setSelected(null); }}><AlertDialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg"><AlertDialogTitle>Delete {selected?.name}?</AlertDialogTitle><AlertDialogDescription>This cannot be undone. Properties in this category may block deletion.</AlertDialogDescription><AlertDialogFooter><AlertDialogCancel disabled={deletion.isPending}>Cancel</AlertDialogCancel><Button variant="destructive" disabled={deletion.isPending} onClick={() => { if (selected) deletion.mutate(selected.id); }}>{deletion.isPending ? "Deleting…" : "Delete"}</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </>;
}

export function CategoriesPending() {
  return <div role="status" aria-label="Loading categories"><Skeleton className="h-9 w-48" /><Skeleton className="mt-7 h-72 w-full" /></div>;
}

export function CategoryPageError({ error, reset }: { error?: unknown; reset: () => void }) {
  const router = useRouter();
  // Muestra el detalle (sin datos sensibles) para poder diagnosticar.
  const detail = error instanceof Error && error.message !== "Couldn't load categories." ? error.message : null;
  return <div role="alert"><h1 className="text-2xl">Couldn't load categories</h1>{detail && <p className="mt-2 text-sm text-muted-foreground">{detail}</p>}<Button className="mt-6" onClick={async () => { await router.invalidate(); reset(); }}>Try again</Button></div>;
}