import { createFileRoute } from "@tanstack/react-router";
import { CategoryForm } from "@/components/admin/CategoryForm";
import { adminHead } from "@/lib/admin-head";

export const Route = createFileRoute("/_authenticated/admin/categories/new")({
  head: () => adminHead("New category"),
  component: () => <CategoryForm id={null} />,
});