import { createFileRoute } from "@tanstack/react-router";
import { MyShowingsPage } from "@/components/showings/MyShowingsPage";
import { pageInput } from "@/lib/showings";
import { myShowingsQuery } from "@/lib/showings-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
export const Route = createFileRoute("/_authenticated/showings")({
  head: () => ({
    meta: [
      { title: "My Showings — JCM Realty Group" },
      { name: "description", content: "Your apartment visits with JCM Realty Group." },
      { property: "og:title", content: "My Showings — JCM Realty Group" },
      { property: "og:description", content: "Your scheduled apartment visits." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  validateSearch: (s) => pageInput.parse(s),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(myShowingsQuery(deps.page)),
  component: () => <MyShowingsPage page={Route.useSearch().page} />,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
