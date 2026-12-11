import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { adminHead } from "@/lib/admin-head";
import { requireModule } from "@/lib/access.functions";
import { OwnerReviewsPage } from "@/components/admin/OwnerReviewsPage";
import { AccessPending, AccessError } from "@/components/admin/AccessPages";

const search = z.object({
  status: z.enum(["sent", "approved", "rejected", "withdrawn", "all"]).catch("sent"),
});

export const Route = createFileRoute("/_authenticated/admin/owner-reviews")({
  validateSearch: search,
  beforeLoad: () => requireModule({ data: { moduleKey: "owner_reviews" } }),
  head: () => adminHead("Application reviews"),
  component: function OwnerReviewsRoute() {
    return <OwnerReviewsPage status={Route.useSearch().status} />;
  },
  pendingComponent: AccessPending,
  errorComponent: AccessError,
});
