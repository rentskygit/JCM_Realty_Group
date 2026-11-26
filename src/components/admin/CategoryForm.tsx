import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Check, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { IconPicker } from "@/components/IconPicker";
import { adminCategoryQuery, categoryRefreshKeys } from "@/lib/admin-categories-query";
import { saveAdminCategory } from "@/lib/admin-categories.functions";
import { categoryDefaults, categorySchema, type CategoryInput, type CategoryValues } from "@/lib/category-form";

export function CategoryForm({ id }: { id: string | null }) {
  return id === null ? <CategoryEditor id={null} initial={categoryDefaults} /> : <ExistingCategory id={id} />;
}

function ExistingCategory({ id }: { id: string }) {
  const { data } = useSuspenseQuery(adminCategoryQuery(id));
  if (!data) return <CategoryNotFound />;
  const initial = { name: data.name, icon: data.icon ?? "bi-house", description: data.description ?? "", sort_order: data.sort_order ?? 0, is_active: data.is_active ?? true };
  return <CategoryEditor key={id} id={id} initial={initial} />;
}

function CategoryEditor({ id, initial }: { id: string | null; initial: CategoryValues }) {
  const { register, control, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<CategoryInput, unknown, CategoryValues>({ resolver: zodResolver(categorySchema), defaultValues: initial });
  const save = useServerFn(saveAdminCategory);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const submit = handleSubmit(async (values) => {
    try {
      await save({ data: { id, values } });
      await Promise.all(categoryRefreshKeys.map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
      toast.success("Category saved");
      await navigate({ to: "/admin/categories" });
    } catch (error) { toast.error(error instanceof Error ? error.message : "Couldn't save category."); }
  });
  return <>
    <Button asChild variant="ghost" className="mb-4 -ml-3"><Link to="/admin/categories"><ArrowLeft />Categories</Link></Button>
    <h1 className="text-3xl">{id ? "Edit category" : "New category"}</h1>
    <form onSubmit={submit} noValidate className="mt-7 max-w-2xl">
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-5 rounded-lg border border-border bg-card p-4 sm:p-6">
        <div className="space-y-2"><Label htmlFor="category-name">Name <span aria-hidden="true" className="text-destructive">*</span></Label><Input id="category-name" {...register("name")} aria-required="true" aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "category-name-error" : undefined} className="auth-input" />{errors.name?.message && <p id="category-name-error" role="alert" className="text-sm text-destructive">{errors.name.message}</p>}</div>
        <div className="space-y-2"><Label htmlFor="category-icon">Icon</Label><IconPicker id="category-icon" value={watch("icon") || "bi-house"} onChange={(icon) => setValue("icon", icon, { shouldDirty: true })} scope="property" placeholder="Select a property icon" /></div>
        <div className="space-y-2"><Label htmlFor="category-description">Description</Label><Textarea id="category-description" {...register("description")} rows={4} className="bg-background" /></div>
        <div className="space-y-2"><Label htmlFor="category-order">Sort order</Label><Input id="category-order" type="number" step="1" {...register("sort_order", { valueAsNumber: true })} aria-invalid={Boolean(errors.sort_order)} aria-describedby={errors.sort_order ? "category-order-error" : undefined} className="auth-input" />{errors.sort_order?.message && <p id="category-order-error" role="alert" className="text-sm text-destructive">{errors.sort_order.message}</p>}</div>
        <Controller name="is_active" control={control} render={({ field }) => <div className="flex items-center gap-3"><Checkbox id="category-active" checked={Boolean(field.value)} onCheckedChange={(checked) => field.onChange(checked === true)} onBlur={field.onBlur} ref={field.ref} /><Label htmlFor="category-active">Active</Label></div>} />
      </fieldset>
      <div className="mt-6 flex flex-wrap justify-end gap-3"><Button asChild variant="outline" disabled={isSubmitting}>{isSubmitting ? <span>Cancel</span> : <Link to="/admin/categories">Cancel</Link>}</Button><Button type="submit" disabled={isSubmitting}>{isSubmitting ? <LoaderCircle className="animate-spin" /> : <Check />}{isSubmitting ? "Saving…" : "Save category"}</Button></div>
    </form>
  </>;
}

export function CategoryNotFound() {
  return <div><h1 className="text-2xl">Category not found</h1><Button asChild variant="outline" className="mt-6"><Link to="/admin/categories">Back to categories</Link></Button></div>;
}