import { createFileRoute } from "@tanstack/react-router";
import { AdminPlaceholder } from "@/components/admin/AdminPlaceholder";

export const Route = createFileRoute("/_authenticated/admin/properties/$id/edit")({
  head: () => ({ meta: [
    { title: "Edit apartment — JCM Realty Group" },
    { name: "description", content: "Administrator apartment management for JCM Realty Group." },
    { property: "og:title", content: "Edit apartment — JCM Realty Group" },
    { property: "og:description", content: "Administrator apartment management." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: () => <AdminPlaceholder title="Edit property" />,
});