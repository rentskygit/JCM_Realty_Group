import { createFileRoute } from "@tanstack/react-router";
import { ComingNext } from "@/components/site/ComingNext";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Login — JCM Realty Group" },
      { name: "description", content: "Login at JCM Realty Group." },
      { property: "og:title", content: "Login — JCM Realty Group" },
      { property: "og:description", content: "Login at JCM Realty Group." },
    ],
  }),
  component: () => <ComingNext title="Login" />,
});
