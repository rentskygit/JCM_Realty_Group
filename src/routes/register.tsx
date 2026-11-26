import { createFileRoute } from "@tanstack/react-router";
import { ComingNext } from "@/components/site/ComingNext";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: "Sign up — JCM Realty Group" },
      { name: "description", content: "Sign up at JCM Realty Group." },
      { property: "og:title", content: "Sign up — JCM Realty Group" },
      { property: "og:description", content: "Sign up at JCM Realty Group." },
    ],
  }),
  component: () => <ComingNext title="Sign up" />,
});
