import { createFileRoute, notFound } from "@tanstack/react-router";
import { CategoryForm, CategoryNotFound } from "@/components/admin/CategoryForm";
import { CategoriesPending, CategoryPageError } from "@/components/admin/CategoriesList";
import { adminCategoryQuery } from "@/lib/admin-categories-query";
import { adminHead } from "@/lib/admin-head";

export const Route = createFileRoute("/_authenticated/admin/categories/$id/edit")({
  loader: async ({ context, params }) => {
    const category = await context.queryClient.ensureQueryData(adminCategoryQuery(params.id));
    if (!category) throw notFound();
    return category;
  },
  head: () => adminHead("Edit category"),
  pendingComponent: CategoriesPending,
  errorComponent: CategoryPageError,
  notFoundComponent: CategoryNotFound,
  component: EditCategory,
});

function EditCategory() {
  const { id } = Route.useParams();
  return <CategoryForm id={id} />;
}