import { createFileRoute, notFound } from "@tanstack/react-router";
import { ComingNext } from "@/components/site/ComingNext";
import { getAdminPropertyNotes } from "@/lib/apartment-detail.functions";

export const Route = createFileRoute("/_authenticated/admin/properties/$id/edit")({
  loader: async ({ params }) => {
    const property = await getAdminPropertyNotes({ data: { id: params.id } });
    if (!property) throw notFound();
    return { id: property.id };
  },
  head: () => ({ meta: [
    { title: "Edit apartment — JCM Realty Group" },
    { name: "description", content: "Administrator apartment management for JCM Realty Group." },
    { property: "og:title", content: "Edit apartment — JCM Realty Group" },
    { property: "og:description", content: "Administrator apartment management." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  errorComponent: () => <ComingNext title="Administrator access required" />,
  notFoundComponent: () => <ComingNext title="Property not found" />,
  component: () => <ComingNext title="Property editor" />,
});