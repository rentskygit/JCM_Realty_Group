import { createFileRoute } from "@tanstack/react-router";
import { DashboardFilterPage } from "@/components/dashboard/DashboardPages";
import { reportSearch } from "@/lib/dashboard";

export const Route = createFileRoute("/_authenticated/dashboard")({
  validateSearch: (s) => reportSearch.parse(s),
  head: () => ({
    meta: [
      { title: "Dashboard — JCM Realty Group" },
      { name: "description", content: "Reports for your JCM Realty Group account." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <DashboardFilterPage initial={Route.useSearch()} />,
});
