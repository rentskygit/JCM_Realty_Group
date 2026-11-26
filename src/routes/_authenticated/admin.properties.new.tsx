import { createFileRoute } from "@tanstack/react-router";
import { PropertyForm, PropertyFormPending, PropertyFormError } from "@/components/admin/PropertyForm";
import { adminHead } from "@/lib/admin-head";
import { propertyFormQuery } from "@/lib/property-form-query";
export const Route = createFileRoute("/_authenticated/admin/properties/new")({
  loader: ({ context }) => context.queryClient.ensureQueryData(propertyFormQuery(null)),
  head: () => adminHead("New property"),
  pendingComponent: PropertyFormPending,
  errorComponent: PropertyFormError,
  component: () => <PropertyForm id={null} />,
});
