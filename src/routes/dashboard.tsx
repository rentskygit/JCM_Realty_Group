import { createFileRoute } from "@tanstack/react-router";
import { ComingNext } from "@/components/site/ComingNext";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — JCM Realty Group" },
      { name: "description", content: "Dashboard at JCM Realty Group." },
      { property: "og:title", content: "Dashboard — JCM Realty Group" },
      { property: "og:description", content: "Dashboard at JCM Realty Group." },
    ],
  }),
  component: () => <ComingNext title="Dashboard" />,
});
