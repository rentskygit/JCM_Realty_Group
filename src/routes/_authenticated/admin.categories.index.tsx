import { createFileRoute } from "@tanstack/react-router";
import { CategoriesList, CategoriesPending, CategoryPageError } from "@/components/admin/CategoriesList";
import { adminCategoriesQuery } from "@/lib/admin-categories-query";
import { adminHead } from "@/lib/admin-head";

export const Route = createFileRoute("/_authenticated/admin/categories/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminCategoriesQuery),
  head: () => adminHead("Categories"),
  pendingComponent: CategoriesPending,
  errorComponent: CategoryPageError,
  component: CategoriesList,
});