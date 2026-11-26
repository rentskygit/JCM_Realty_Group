import { createFileRoute } from "@tanstack/react-router";
import { PropertyForm, PropertyFormPending, PropertyFormError, PropertyFormNotFound } from "@/components/admin/PropertyForm";
import { propertyFormQuery } from "@/lib/property-form-query";

export const Route = createFileRoute("/_authenticated/admin/properties/$id/edit")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(propertyFormQuery(params.id)),
  head: () => ({ meta: [
    { title: "Edit apartment — JCM Realty Group" },
    { name: "description", content: "Administrator apartment management for JCM Realty Group." },
    { property: "og:title", content: "Edit apartment — JCM Realty Group" },
    { property: "og:description", content: "Administrator apartment management." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  pendingComponent: PropertyFormPending,
  errorComponent: PropertyFormError,
  notFoundComponent: PropertyFormNotFound,
  component: EditProperty,
});
function EditProperty() { const { id } = Route.useParams(); return <PropertyForm id={id} />; }