import { createFileRoute } from "@tanstack/react-router";
import { ProfilePage } from "@/components/account/ProfilePage";
import { myQualificationQuery } from "@/lib/qualifications-query";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";
export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "My profile — JCM Realty Group" },
      {
        name: "description",
        content: "Manage your personal information, email, password and rental account.",
      },
      { property: "og:title", content: "My profile — JCM Realty Group" },
      {
        property: "og:description",
        content: "Manage your personal information, email, password and rental account.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(myQualificationQuery),
  component: ProfilePage,
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
