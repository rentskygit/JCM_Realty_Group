import { createFileRoute } from "@tanstack/react-router";
import { ComingNext } from "@/components/site/ComingNext";

export const Route = createFileRoute("/apartments/$slug")({
  head: () => ({
    meta: [
      { title: "Apartment details — JCM Realty Group" },
      { name: "description", content: "Apartment details from JCM Realty Group." },
      { property: "og:title", content: "Apartment details — JCM Realty Group" },
      { property: "og:description", content: "Apartment details from JCM Realty Group." },
    ],
  }),
  component: () => <ComingNext title="Apartment details" />,
});
