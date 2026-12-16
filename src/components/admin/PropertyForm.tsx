import { useEffect, useRef, useState, type ReactNode, type ComponentType, type FormEvent, type KeyboardEvent, type FocusEvent } from "react";
import { DateInput } from "@/components/ui/date-input";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { FormProvider, useForm, useFormContext, Controller, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format, parseISO } from "date-fns";
import { ArrowLeft, House, Ruler, DollarSign, Sparkles, PawPrint, ShieldCheck, FileText, CircleCheck, LockKeyhole, Check, CalendarIcon, Pencil, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Skeleton } from "@/components/ui/skeleton";
import { propertyFormSchema, propertyDefaults, propertySlug, type PropertyFormValues } from "@/lib/property-form";
import { propertyFormQuery } from "@/lib/property-form-query";
import { savePropertyForm, type getPropertyForm } from "@/lib/property-form.functions";
import { getPropertyRental } from "@/lib/property-activity.functions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PropertyImages } from "@/components/admin/PropertyImages";
import { applyPropertyImages, setPropertyImageOrder } from "@/lib/property-images.functions";
import { uploadPropertyImages } from "@/lib/property-image-upload";
import { validateImageBatch, type PendingImage, type ImageChanges } from "@/lib/property-images";

type FormData = Awaited<ReturnType<typeof getPropertyForm>>;
type StringField = { [K in keyof PropertyFormValues]: PropertyFormValues[K] extends string ? K : never }[keyof PropertyFormValues];
type NumberField = { [K in keyof PropertyFormValues]: PropertyFormValues[K] extends number ? K : never }[keyof PropertyFormValues];
type BooleanField = { [K in keyof PropertyFormValues]: PropertyFormValues[K] extends boolean ? K : never }[keyof PropertyFormValues];

function FieldShell({ name, label, required, privateNote, children }: { name: keyof PropertyFormValues; label: string; required?: boolean; privateNote?: boolean; children: ReactNode }) {
  const { formState: { errors } } = useFormContext<PropertyFormValues>();
  const message = errors[name]?.message;
  return <div className="min-w-0 space-y-2"><Label htmlFor={name} className="flex items-center gap-2 text-sm font-medium">{privateNote && <LockKeyhole className="size-4 text-destructive" />}{label}{required && <span className="text-destructive" aria-hidden="true">*</span>}</Label>{children}{typeof message === "string" && <p id={`${name}-error`} role="alert" className="text-sm text-destructive">{message}</p>}</div>;
}
function TextField({ name, label, required, numeric, maxLength, rows, placeholder, privateNote }: { name: StringField | NumberField; label: string; required?: boolean; numeric?: boolean; maxLength?: number; rows?: number; placeholder?: string; privateNote?: boolean }) {
  const { register, formState: { errors } } = useFormContext<PropertyFormValues>();
  const registered = register(name, numeric ? { valueAsNumber: true } : {});
  // Números: sin ceros a la izquierda ("03" → "3") y nunca negativos
  const cleanNumber = (event: FormEvent<HTMLInputElement>) => {
    const el = event.currentTarget;
    let v = el.value;
    if (v.includes("-")) v = v.replace(/-/g, "");
    if (/^0+\d/.test(v)) v = v.replace(/^0+(?=\d)/, "");
    if (v !== el.value) el.value = v;
  };
  const props = { ...registered, ...(numeric ? { onInput: cleanNumber, onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === "-" || e.key === "e" || e.key === "E" || e.key === "+") e.preventDefault(); }, onFocus: (e: FocusEvent<HTMLInputElement>) => { if (e.currentTarget.value === "0") e.currentTarget.select(); } } : {}), id: name, "aria-required": Boolean(required), "aria-invalid": Boolean(errors[name]), "aria-describedby": errors[name] ? `${name}-error` : undefined, maxLength, placeholder };
  return <FieldShell name={name} label={label} required={Boolean(required)} privateNote={Boolean(privateNote)}>{rows ? <Textarea {...props} rows={rows} className="min-h-0 bg-background p-3 focus-visible:border-copper focus-visible:ring-copper/20" /> : <Input {...props} type={numeric ? "number" : name === "virtual_tour_url" ? "url" : "text"} step={name === "rent" || name === "deposit" ? "0.01" : numeric ? "1" : undefined} min={numeric ? 0 : undefined} inputMode={name === "zip_code" ? "numeric" : numeric ? "decimal" : "text"} className="auth-input" />}</FieldShell>;
}
function SelectField({ name, label, items, required }: { name: StringField; label: string; items: { id: string; name: string }[]; required?: boolean }) {
  const { control, formState: { errors } } = useFormContext<PropertyFormValues>();
  return <FieldShell name={name} label={label} required={Boolean(required)}><Controller control={control} name={name} render={({ field }) => <Select value={field.value || "none"} onValueChange={(value) => field.onChange(value === "none" ? "" : value)}><SelectTrigger id={name} ref={field.ref} onBlur={field.onBlur} aria-required={Boolean(required)} aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `${name}-error` : undefined} className="auth-input w-full focus-visible:border-copper focus-visible:ring-copper/20"><SelectValue placeholder="Select…" /></SelectTrigger><SelectContent><SelectItem value="none">{required ? "Select…" : "None"}</SelectItem>{items.map((item) => <SelectItem value={item.id} key={item.id}>{item.name}</SelectItem>)}</SelectContent></Select>} /></FieldShell>;
}
function BooleanControl({ name, label }: { name: BooleanField; label: string }) {
  const { control } = useFormContext<PropertyFormValues>();
  return <Controller control={control} name={name} render={({ field }) => <div className="flex min-h-10 items-center gap-3"><Checkbox id={name} ref={field.ref} checked={field.value === true} onCheckedChange={(value) => field.onChange(value === true)} onBlur={field.onBlur} /><Label htmlFor={name} className="text-sm leading-5">{label}</Label></div>} />;
}
function Section({ title, icon: Icon, children }: { title: string; icon: ComponentType<{ className?: string }>; children: ReactNode }) {
  return <section className="mb-6 rounded-lg border border-border bg-card p-4 sm:p-6"><h2 className="mb-4 flex items-center gap-3 border-b border-border pb-3 text-lg font-bold"><Icon className="size-5 shrink-0 text-copper" />{title}</h2><div className="grid grid-cols-1 gap-4 md:grid-cols-2">{children}</div></section>;
}
function MultipleOptions({ name, label, options }: { name: "amenities" | "utilities"; label: string; options: FormData["options"] }) {
  const { control } = useFormContext<PropertyFormValues>();
  return <fieldset className="min-w-0 space-y-3"><legend className="mb-3 text-sm font-medium">{label}</legend><Controller control={control} name={name} render={({ field }) => <div className="space-y-3">{options.length ? options.map((option) => <div key={option.id} className="flex items-center gap-3"><Checkbox id={`${name}-${option.id}`} checked={field.value.includes(option.id)} onCheckedChange={(checked) => field.onChange(checked === true ? [...field.value, option.id] : field.value.filter((id) => id !== option.id))} /><Label htmlFor={`${name}-${option.id}`} className="text-sm leading-5">{option.name}</Label></div>) : <p className="text-sm text-muted-foreground">No options available</p>}</div>} /></fieldset>;
}

export function PropertyForm({ id }: { id: string | null }) {
  const { data } = useSuspenseQuery(propertyFormQuery(id));
  return <PropertyEditor key={id ?? "new"} id={id} data={data} />;
}
function PropertyEditor({ id, data }: { id: string | null; data: FormData }) {
  const methods = useForm<PropertyFormValues>({ resolver: zodResolver(propertyFormSchema), defaultValues: data.initial ?? propertyDefaults });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const save = useServerFn(savePropertyForm);
  const applyImages = useServerFn(applyPropertyImages);
  const saveImageOrder = useServerFn(setPropertyImageOrder);
  const [savedId, setSavedId] = useState(id);
  // Super Admin in "All companies" chooses the owner company of a new property.
  const [companyId, setCompanyId] = useState<string | null>(data.companyId);
  // Las categorías son las mismas para todas las compañías (las define JCM).
  const categories = data.categories;
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [deletedImages, setDeletedImages] = useState<string[]>([]);
  // Orden de las fotos (la primera es la portada): existentes por su orden guardado, luego las nuevas
  const initialOrder = [...data.images]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || (a.sort_order ?? 9999) - (b.sort_order ?? 9999))
    .map((image) => image.id);
  const [imageOrder, setImageOrder] = useState<string[]>(initialOrder);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null);
  const stagedUploads = useRef<ImageChanges["uploads"] | null>(null);
  const previews = useRef(pendingImages);
  previews.current = pendingImages;
  useEffect(() => () => { for (const image of previews.current) URL.revokeObjectURL(image.preview); }, []);
  const [dateOpen, setDateOpen] = useState(false);
  const [slugOpen, setSlugOpen] = useState(false);
  const { register, control, watch, setValue, handleSubmit, formState: { isSubmitting, errors } } = methods;
  // useWatch (y no watch): vuelve a dibujar el formulario siempre que cambian estos campos
  const smallDogs = useWatch({ control, name: "allow_small_dogs" }) === true;
  const petFriendly = useWatch({ control, name: "pet_friendly" }) === true;
  const address = useWatch({ control, name: "address" }) ?? "";
  const slug = useWatch({ control, name: "slug" }) ?? "";
  const optionsFor = (group: string) => data.options.filter((option) => option.group_name === group && (option.is_active || Object.values(data.initial ?? {}).some((value) => value === option.id || (Array.isArray(value) && value.includes(option.id)))));
  const rentalOf = useServerFn(getPropertyRental);
  // Alerta: la propiedad está rentada por un cliente y se le quiere cambiar el estado.
  const [unlink, setUnlink] = useState<{ client: string; values: PropertyFormValues } | null>(null);
  const [unlinking, setUnlinking] = useState(false);
  const submit = handleSubmit(async (values) => {
    if (savedId && data.initial?.status === "rented" && values.status !== "rented") {
      try {
        const rental = await rentalOf({ data: { id: savedId } });
        if (rental) {
          setUnlink({ client: rental.name, values });
          return;
        }
      } catch {
        toast.error("Couldn't check the rental of this property. Please try again.");
        return;
      }
    }
    await persist(values, false);
  }, (invalid) => { toast.error("Please check the highlighted fields."); if (invalid.slug) setSlugOpen(true); });
  async function persist(values: PropertyFormValues, releaseRental: boolean) {
    // Sin mascotas: no se guarda el resto de la política de mascotas
    if (!values.pet_friendly) values = { ...values, max_pets: 0, allow_cats: false, allow_small_dogs: false, small_dog_max_weight: 0, allow_large_dogs: false };
    if (data.companies.length && !companyId) { toast.error("Select the company that owns this property."); return; }
    let propertyId = savedId;
    let detailsSaved = false;
    const progressToast = "property-image-progress";
    try {
      validateImageBatch([], data.images.length, deletedImages.length, pendingImages.length);
      const saved = await save({ data: { id: propertyId, values, releaseRental, companyId } });
      detailsSaved = true;
      propertyId = saved.id;
      setSavedId(propertyId);
      if (pendingImages.length || deletedImages.length) {
        const uploads = stagedUploads.current ?? await uploadPropertyImages(saved.companyId, propertyId, pendingImages, (current, total) => {
          setUploadProgress({ current, total }); toast.loading(`Uploading image ${current} of ${total}...`, { id: progressToast });
        });
        stagedUploads.current = uploads;
        const result = await applyImages({ data: { propertyId, deleteIds: deletedImages, uploads } });
        if (result.cleanupFailed) toast.warning("Images saved, but some unused photo files could not be removed.");
        stagedUploads.current = null;
        // Las fotos nuevas se identifican por su ruta (mismo orden en que se subieron)
        const pathOf = new Map(pendingImages.map((image, i) => [image.id, uploads[i]?.path]));
        const order = imageOrder.filter((key) => !deletedImages.includes(key)).flatMap((key) => {
          const path = pathOf.get(key);
          return path ? [{ path }] : data.images.some((image) => image.id === key) ? [{ id: key }] : [];
        });
        await saveImageOrder({ data: { propertyId, order } });
      } else if (imageOrder.join() !== initialOrder.join()) {
        await saveImageOrder({ data: { propertyId, order: imageOrder.map((id) => ({ id })) } });
      }
    } catch (error) {
      if (error instanceof Error && error.message === "RENTAL_LINKED") {
        toast.error("This property is rented by a client. Confirm to undo the rental and try again.");
        return;
      }
      toast.error(`${detailsSaved ? "Property details are saved. " : ""}${error instanceof Error ? error.message : "Couldn't save images."}${stagedUploads.current ? " Save again to retry image changes." : ""}`);
      return;
    } finally { toast.dismiss(progressToast); setUploadProgress(null); }
    toast.success("Property saved");
    for (const key of ["admin-properties", "admin-property-form", "apartments", "apartment-detail", "home-stats"]) void queryClient.invalidateQueries({ queryKey: [key] });
    if (releaseRental) void queryClient.invalidateQueries({ queryKey: ["clients"] });
    await navigate({ to: "/admin/properties", search: {} });
  }
  return <>
    <AlertDialog open={Boolean(unlink)} onOpenChange={(open) => { if (!open && !unlinking) setUnlink(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>This property has a client linked to its rental</AlertDialogTitle>
          <AlertDialogDescription>
            <strong>{unlink?.client}</strong> is linked to the rental of this property. Do you want to undo the rental and unlink the client?
            The client will go back to their previous status (the history is kept) and the property will change to{" "}
            <strong>{unlink?.values.status === "inactive" ? "Inactive" : "Active"}</strong>.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={unlinking}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={unlinking}
            onClick={(event) => {
              event.preventDefault();
              const pending = unlink;
              if (!pending) return;
              setUnlinking(true);
              void persist(pending.values, true).finally(() => { setUnlinking(false); setUnlink(null); });
            }}
          >
            {unlinking ? "Saving…" : "Yes, undo rental"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <Button asChild variant="ghost" className="mb-4 -ml-3"><Link to="/admin/properties" search={{}}><ArrowLeft />Properties</Link></Button>
    <h1 className="mb-7 text-3xl">{savedId ? "Edit property" : "New property"}</h1>
    {data.initial?.status === "to_edit" && <div role="status" className="mb-6 max-w-5xl rounded-lg border border-warning-border bg-warning p-4 text-sm text-warning-foreground"><p className="font-semibold">To edit — imported from Airtable</p><p className="mt-1">This property is hidden from the website. Complete the information (category, ZIP code, square feet, available date and photos) and change the status to <strong>Active</strong> to publish it.</p></div>}
    {data.airtable && <p className="mb-6 flex max-w-5xl flex-wrap items-center gap-2 text-sm text-muted-foreground"><span className="rounded-md border border-border px-2 py-0.5 text-xs font-medium">Airtable: {data.airtable.status ?? "no status"}</span>{data.airtable.listingUrl && <a className="underline underline-offset-4" href={data.airtable.listingUrl} target="_blank" rel="noreferrer">Listing link</a>}{data.airtable.applicationUrl && <a className="underline underline-offset-4" href={data.airtable.applicationUrl} target="_blank" rel="noreferrer">Application link</a>}<span>Changes are copied to Airtable when you save.</span></p>}
    <FormProvider {...methods}><form onSubmit={submit} noValidate className="max-w-5xl">
      <fieldset disabled={isSubmitting} className="min-w-0">
      <input type="hidden" {...register("slug")} />
      <Section title="Basic Information" icon={House}>
        {data.companies.length > 0 && <div className="min-w-0 space-y-2 md:col-span-2"><Label htmlFor="company" className="flex items-center gap-2 text-sm font-medium">Company<span className="text-destructive" aria-hidden="true">*</span></Label><Select value={companyId ?? "none"} onValueChange={(value) => setCompanyId(value === "none" ? null : value)}><SelectTrigger id="company" aria-required="true" className="bg-background"><SelectValue placeholder="Select the company that owns this property" /></SelectTrigger><SelectContent><SelectItem value="none">Select a company</SelectItem>{data.companies.map((company) => <SelectItem key={company.id} value={company.id}>{company.name}</SelectItem>)}</SelectContent></Select><p className="text-sm text-muted-foreground">You are in All companies: choose which company this property belongs to.</p></div>}
        <SelectField name="category_id" label="Category" required items={categories.filter((category) => category.is_active || category.id === data.initial?.category_id)} />
        <TextField name="address" label="Address" required maxLength={300} />
        <TextField name="city" label="City" maxLength={100} /><TextField name="state" label="State" maxLength={50} />
        <TextField name="zip_code" label="ZIP Code" required maxLength={5} /><TextField name="unit_type" label="Unit type" required maxLength={100} />
        <div className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground md:col-span-2"><span className="min-w-0 break-all">/apartments/{slug || propertySlug(address)}</span><Popover open={slugOpen} onOpenChange={setSlugOpen}><PopoverTrigger asChild><Button type="button" variant="ghost" size="icon" aria-label="Edit property URL" title="Edit property URL"><Pencil className="size-4" /></Button></PopoverTrigger><PopoverContent className="max-w-[calc(100vw-2rem)]"><Label htmlFor="slug-editor">Slug</Label><Input id="slug-editor" value={slug} onChange={(event) => setValue("slug", event.target.value, { shouldDirty: true, shouldValidate: true })} placeholder={propertySlug(address)} maxLength={350} className="mt-2" />{errors.slug?.message && <p role="alert" className="mt-2 text-sm text-destructive">{errors.slug.message}</p>}</PopoverContent></Popover></div>
      </Section>
      <Section title="Unit Details" icon={Ruler}><TextField name="bathrooms" label="Bathrooms" placeholder="1.5" maxLength={50} /><TextField name="square_feet" label="Square feet" numeric required /><TextField name="virtual_tour_url" label="Virtual tour URL" maxLength={2048} /></Section>
      <Section title="Pricing & Lease" icon={DollarSign}>
        <TextField name="rent" label="Rent (USD)" numeric required /><TextField name="deposit" label="Deposit (USD)" numeric required />
        <FieldShell name="available_date" label="Available date" required><Controller name="available_date" control={control} render={({ field }) => <DateInput id="available_date" className="h-11" buttonRef={field.ref} onBlur={field.onBlur} required invalid={Boolean(errors.available_date)} aria-describedby={errors.available_date ? "available_date-error" : undefined} value={field.value ?? ""} onChange={(v) => field.onChange(v)} />} /></FieldShell>
        <SelectField name="lease_term_id" label="Lease term" items={optionsFor("lease_term")} />
      </Section>
      <Section title="Amenities & Features" icon={Sparkles}>
        <SelectField name="parking_type_id" label="Parking type" items={optionsFor("parking_type")} /><TextField name="parking_spot" label="Parking spot" maxLength={100} />
        <SelectField name="cooling_system_id" label="Cooling system" items={optionsFor("cooling_system")} /><SelectField name="heating_system_id" label="Heating system" items={optionsFor("heating_system")} />
        <SelectField name="laundry_id" label="Laundry" items={optionsFor("laundry")} /><div className="hidden md:block" />
        <MultipleOptions name="amenities" label="Other amenities" options={optionsFor("amenity")} /><MultipleOptions name="utilities" label="Utilities included" options={optionsFor("utility")} />
      </Section>
      <Section title="Pet Policy" icon={PawPrint}>
        <BooleanControl name="pet_friendly" label="Pet friendly" />
        {/* El resto de la política de mascotas solo aplica si la propiedad acepta mascotas */}
        {petFriendly ? <>
          <TextField name="max_pets" label="Max pets" numeric />
          <BooleanControl name="allow_cats" label="Allow cats" /><BooleanControl name="allow_small_dogs" label="Allow small dogs" />
          {smallDogs && <TextField name="small_dog_max_weight" label="Small dog max weight (lb)" numeric />}
          <BooleanControl name="allow_large_dogs" label="Allow large dogs" />
        </> : <p className="self-center text-sm text-muted-foreground">No pets allowed. Check "Pet friendly" to set the pet policy.</p>}
      </Section>
      <Section title="Screening" icon={ShieldCheck}><TextField name="income_to_rent_ratio" label="Income to rent ratio" numeric /><BooleanControl name="allow_eviction_older_than_5_years" label="Allow eviction older than 5 years" /></Section>
      <Section title="Content" icon={FileText}><div className="md:col-span-2"><TextField name="description" label="Description" rows={6} maxLength={20000} /></div><TextField name="restrictions" label="Restrictions" rows={3} maxLength={10000} placeholder="Public — visible to clients" /><TextField name="internal_restrictions" label="Internal restrictions" rows={3} maxLength={10000} placeholder="Private — admin only" privateNote /></Section>
      <PropertyImages existing={data.images} deleted={deletedImages} pending={pendingImages} order={imageOrder} onOrder={setImageOrder} onDeleted={setDeletedImages} onPending={(next) => { setPendingImages(next); setImageOrder((order) => [...order.filter((key) => data.images.some((image) => image.id === key) || next.some((image) => image.id === key)), ...next.filter((image) => !order.includes(image.id)).map((image) => image.id)]); }} progress={uploadProgress} disabled={isSubmitting || stagedUploads.current !== null} />
      <Section title="Status" icon={CircleCheck}><SelectField name="status" label="Status" items={[{ id: "active", name: "Active" }, { id: "inactive", name: "Inactive" }, { id: "rented", name: "Rented" }, { id: "to_edit", name: "To edit (hidden)" }]} required /></Section>
      </fieldset>
      <div className="sticky bottom-0 z-10 flex flex-wrap justify-end gap-3 border-t border-border bg-background px-3 py-4 sm:px-6"><Button type="button" variant="outline" disabled={isSubmitting} onClick={() => void navigate({ to: "/admin/properties", search: {} })}>Cancel</Button><Button type="submit" disabled={isSubmitting}>{isSubmitting ? <LoaderCircle className="animate-spin" /> : <Check />}{isSubmitting ? "Saving…" : "Save property"}</Button></div>
    </form></FormProvider>
  </>;
}

export function PropertyFormPending() { return <div><Skeleton className="mb-7 h-9 w-60" /><Skeleton className="mb-6 h-96 w-full" /><Skeleton className="h-80 w-full" /></div>; }
export function PropertyFormError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return <div role="alert"><h1 className="text-2xl">Couldn't load the property form</h1><Button className="mt-6" onClick={async () => { await router.invalidate(); reset(); }}>Try again</Button></div>;
}
export function PropertyFormNotFound() { return <div><h1 className="text-2xl">Property not found</h1><Button asChild variant="outline" className="mt-6"><Link to="/admin/properties" search={{}}>Back to properties</Link></Button></div>; }