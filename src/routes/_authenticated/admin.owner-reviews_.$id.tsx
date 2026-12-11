import { createFileRoute } from "@tanstack/react-router";
import { adminHead } from "@/lib/admin-head";
import { requireModule } from "@/lib/access.functions";
import { OwnerReviewDetailPage } from "@/components/admin/OwnerReviewsPage";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";

export const Route = createFileRoute("/_authenticated/admin/owner-reviews_/$id")({
  beforeLoad: () => requireModule({ data: { moduleKey: "owner_reviews" } }),
  head: () => adminHead("Review application"),
  component: function OwnerReviewRoute() {
    return <OwnerReviewDetailPage id={Route.useParams().id} />;
  },
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
