import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listAirtableStatuses } from "@/lib/airtable.functions";
import { AirtableSyncPanel } from "@/components/admin/AirtableSyncPanel";
import { useState } from "react";
import { z } from "zod";
import { Plus, Search, Eye, Pencil, Trash2, ChevronLeft, ChevronRight, RotateCcw, ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { listAdminProperties, deleteAdminProperty } from "@/lib/admin.functions";
import { filterPropertyRows, propertyPage } from "@/lib/admin-properties";
import { adminHead } from "@/lib/admin-head";
import { formatMoney, sortImages } from "@/lib/apartment-detail";
import { resolveImageUrl } from "@/lib/properties";
import { PropertyViewsButton } from "@/components/admin/PropertyViewsButton";
import { LocatePropertiesButton } from "@/components/admin/LocatePropertiesButton";
import { PropertyActivityButton } from "@/components/admin/PropertyActivityButton";
import { CompanyCell } from "@/components/admin/CompanySwitcher";

const listQuery = queryOptions({ queryKey: ["admin-properties"], queryFn: () => listAdminProperties() });
const filtersSchema = z.object({ q: z.string().optional().catch(undefined), category: z.string().optional().catch(undefined), status: z.enum(["active", "inactive", "rented", "to_edit"]).optional().catch(undefined), airtable: z.enum(["available", "soon", "rented", "archived", "none", "unlinked"]).optional().catch(undefined), page: z.coerce.number().int().positive().optional().catch(undefined) });

// Estado de la propiedad en Airtable (columna AVAILABILITY).
const AIRTABLE_LABEL: Record<string, string> = { AVAILABLE: "Available", SOON: "Soon", RENTED: "Rented", ARCHIVED: "Archived" };
const AIRTABLE_FILTER: Record<string, string | null> = { available: "AVAILABLE", soon: "SOON", rented: "RENTED", archived: "ARCHIVED", none: null };
function airtableBadge(value: string | null) {
  const cls = value === "AVAILABLE" || value === "SOON" ? "border-success/30 text-success" : value === "RENTED" ? "border-primary/40 text-primary" : "border-border text-muted-foreground";
  return <span title="Status in Airtable" className={`mt-1 block w-fit rounded-md border px-2 py-0.5 text-[11px] ${cls}`}>Airtable: {value ? (AIRTABLE_LABEL[value] ?? value) : "No status"}</span>;
}

export const Route = createFileRoute("/_authenticated/admin/properties/")({
  validateSearch: (input) => filtersSchema.parse(input),
  loader: ({ context }) => context.queryClient.ensureQueryData(listQuery),
  head: () => adminHead("Properties"),
  pendingComponent: () => <div><Skeleton className="h-9 w-48" /><Skeleton className="mt-8 h-20 w-full" /><Skeleton className="mt-6 h-96 w-full" /></div>,
  notFoundComponent: () => <p>No properties found.</p>,
  errorComponent: function PropertiesError({ reset }) {
    const router = useRouter();
    return <div role="alert"><h1 className="text-3xl">Properties</h1><p className="my-6 text-destructive">Couldn't load properties.</p><Button onClick={async () => { await router.invalidate(); reset(); }}>Try again</Button></div>;
  },
  component: AdminProperties,
});

function AdminProperties() {
  const { data } = useSuspenseQuery(listQuery);
  const loadAirtable = useServerFn(listAirtableStatuses);
  const airtable = useQuery({ queryKey: ["airtable-statuses"], queryFn: () => loadAirtable(), staleTime: 60_000 }).data ?? {};
  const filters = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<{ id: string; address: string } | null>(null);
  const filtered = filterPropertyRows(data.properties, {
    ...(filters.q !== undefined ? { q: filters.q } : {}),
    ...(filters.category !== undefined ? { category: filters.category } : {}),
    ...(filters.status !== undefined ? { status: filters.status } : {}),
  }).filter((property) => {
    if (!filters.airtable) return true;
    const linked = property.id in airtable;
    if (filters.airtable === "unlinked") return !linked;
    return linked && (airtable[property.id] ?? null) === AIRTABLE_FILTER[filters.airtable];
  });
  const pagination = propertyPage(filtered, filters.page);
  const deletion = useMutation({
    mutationFn: (id: string) => deleteAdminProperty({ data: { id } }),
    onSuccess: async (result) => {
      setSelected(null);
      toast.success("Property deleted");
      if (result.cleanupFailed) toast.warning("The property was deleted, but some photo files could not be removed.");
      await Promise.all([qc.invalidateQueries({ queryKey: ["admin-properties"] }), qc.invalidateQueries({ queryKey: ["apartments"] }), qc.invalidateQueries({ queryKey: ["apartment-detail"] }), qc.invalidateQueries({ queryKey: ["home-stats"] })]);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Couldn't delete property."),
  });
  const update = (values: Partial<typeof filters>) => { void navigate({ to: "/admin/properties", search: { ...filters, ...values, page: 1 }, replace: true }); };
  return <>
    <div className="flex flex-wrap items-center justify-between gap-4"><div><h1 className="text-3xl">Properties</h1><p className="mt-2 text-muted-foreground">Manage your listings</p></div><AirtableSyncPanel /><div className="flex flex-wrap gap-2"><LocatePropertiesButton /><Button asChild><Link to="/admin/properties/new"><Plus />New property</Link></Button></div></div>
    <div className="my-7 grid gap-3 border-y border-border py-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[minmax(200px,1fr)_minmax(150px,1fr)_minmax(150px,1fr)_minmax(150px,1fr)_auto]">
      <div className="relative"><Search className="absolute left-3 top-3 size-4 text-muted-foreground" /><Input className="h-10 pl-9" aria-label="Search properties" placeholder="Address, city or ZIP" value={filters.q || ""} onChange={(event) => update({ q: event.target.value })} /></div>
      <Select value={filters.category || "all"} onValueChange={(value) => update({ category: value === "all" ? undefined : value })}><SelectTrigger className="h-10" aria-label="Filter by category"><SelectValue placeholder="All categories" /></SelectTrigger><SelectContent><SelectItem value="all">All categories</SelectItem>{data.categories.map((category) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}</SelectContent></Select>
      <Select value={filters.status || "all"} onValueChange={(value) => update({ status: value === "active" || value === "inactive" || value === "rented" || value === "to_edit" ? value : undefined })}><SelectTrigger className="h-10" aria-label="Filter by status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Inactive</SelectItem><SelectItem value="rented">Rented</SelectItem><SelectItem value="to_edit">To edit</SelectItem></SelectContent></Select>
      {Object.keys(airtable).length > 0 && <Select value={filters.airtable || "all"} onValueChange={(value) => update({ airtable: value === "all" ? undefined : (value as NonNullable<typeof filters.airtable>) })}><SelectTrigger className="h-10" aria-label="Filter by Airtable status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All Airtable statuses</SelectItem><SelectItem value="available">Airtable: Available</SelectItem><SelectItem value="soon">Airtable: Soon</SelectItem><SelectItem value="rented">Airtable: Rented</SelectItem><SelectItem value="archived">Airtable: Archived</SelectItem><SelectItem value="none">Airtable: No status</SelectItem><SelectItem value="unlinked">Not in Airtable</SelectItem></SelectContent></Select>}
      <Button variant="outline" className="h-10" onClick={() => void navigate({ to: "/admin/properties", search: {}, replace: true })}><RotateCcw />Clear</Button>
    </div>
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <Table className="min-w-[850px]"><TableHeader><TableRow>{[...(data.allCompanies ? ["Company"] : []), "Image", "Category", "Address", "Unit", "Rent", "Status", "Views", "Actions"].map((title) => <TableHead key={title} className="px-4">{title}</TableHead>)}</TableRow></TableHeader><TableBody>
        {pagination.rows.map((property) => {
          const image = resolveImageUrl(sortImages(property.images)[0]?.image_path, "property-media");
          return <TableRow key={property.id} className="hover:bg-muted">{data.allCompanies && <TableCell className="px-4"><CompanyCell name={property.company?.name} /></TableCell>}<TableCell className="px-4 py-3">{image ? <img src={image} alt={property.address} loading="lazy" className="size-12 rounded-md object-cover" /> : <span className="flex size-12 items-center justify-center rounded-md bg-surface text-muted-foreground"><ImageIcon className="size-5" /></span>}</TableCell><TableCell className="px-4">{property.category?.name || "—"}</TableCell><TableCell className="px-4"><span className="block font-medium">{property.address}</span><span className="text-xs text-muted-foreground">{[property.city, property.zip_code].filter(Boolean).join(", ")}</span></TableCell><TableCell className="px-4">{property.unit_type}</TableCell><TableCell className="whitespace-nowrap px-4">{property.rent != null && property.rent > 0 ? formatMoney(property.rent) : "Contact for pricing"}</TableCell><TableCell className="px-4"><span className={`inline-flex rounded-md px-2 py-1 text-xs font-medium ${property.status === "active" ? "bg-success/10 text-success" : property.status === "rented" ? "bg-primary text-primary-foreground" : property.status === "to_edit" ? "border border-warning-border bg-warning text-warning-foreground" : "bg-destructive/10 text-destructive"}`}>{property.status === "active" ? "Active" : property.status === "inactive" ? "Inactive" : property.status === "rented" ? "Rented" : property.status === "to_edit" ? "To edit" : property.status}</span>{property.id in airtable && airtableBadge(airtable[property.id] ?? null)}</TableCell><TableCell className="px-4"><PropertyViewsButton propertyId={property.id} address={property.address} count={property.views_count ?? 0} /></TableCell><TableCell className="px-4"><div className="flex gap-1">
            <PropertyActivityButton propertyId={property.id} address={property.address} />
            <Button asChild variant="ghost" size="icon"><Link to="/apartments/$slug" params={{ slug: property.slug }} aria-label={`View ${property.address}`} title="View property"><Eye /></Link></Button>
            <Button asChild variant="ghost" size="icon"><Link to="/admin/properties/$id/edit" params={{ id: property.id }} aria-label={`Edit ${property.address}`} title="Edit property"><Pencil /></Link></Button>
            <Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete ${property.address}`} title="Delete property" onClick={() => setSelected({ id: property.id, address: property.address })}><Trash2 /></Button>
          </div></TableCell></TableRow>;
        })}
        {!filtered.length && <TableRow><TableCell colSpan={data.allCompanies ? 9 : 8} className="py-16 text-center text-muted-foreground">No properties found. Create your first property.</TableCell></TableRow>}
      </TableBody></Table>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3"><p className="text-sm text-muted-foreground">{filtered.length} properties · Page {pagination.page} of {pagination.pages}</p><div className="flex gap-2"><Button variant="outline" size="icon" aria-label="Previous page" title="Previous page" disabled={pagination.page === 1} onClick={() => void navigate({ to: "/admin/properties", search: { ...filters, page: pagination.page - 1 } })}><ChevronLeft /></Button><Button variant="outline" size="icon" aria-label="Next page" title="Next page" disabled={pagination.page === pagination.pages} onClick={() => void navigate({ to: "/admin/properties", search: { ...filters, page: pagination.page + 1 } })}><ChevronRight /></Button></div></div>
    </div>
    <AlertDialog open={Boolean(selected)} onOpenChange={(open) => { if (!open && !deletion.isPending) setSelected(null); }}><AlertDialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg"><AlertDialogTitle>Delete {selected?.address}?</AlertDialogTitle><AlertDialogDescription>This cannot be undone.</AlertDialogDescription><AlertDialogFooter><AlertDialogCancel disabled={deletion.isPending}>Cancel</AlertDialogCancel><Button variant="destructive" disabled={deletion.isPending} onClick={() => { if (selected) deletion.mutate(selected.id); }}>{deletion.isPending ? "Deleting…" : "Delete"}</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </>;
}