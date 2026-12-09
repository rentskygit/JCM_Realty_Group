import { createFileRoute } from "@tanstack/react-router";
import { DashboardReportPage } from "@/components/dashboard/DashboardPages";
import { reportSearch } from "@/lib/dashboard";

// Reporte con gráficas de los módulos elegidos en el filtro del dashboard.
export const Route = createFileRoute("/_authenticated/dashboard_/report")({
  validateSearch: (s) => reportSearch.parse(s),
  head: () => ({
    meta: [{ title: "Report — JCM Realty Group" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <DashboardReportPage search={Route.useSearch()} />,
});
