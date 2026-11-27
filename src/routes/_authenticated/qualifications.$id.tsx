import { createFileRoute, Outlet, notFound } from "@tanstack/react-router";
import { myQualificationQuery } from "@/lib/qualifications-query";
export const Route = createFileRoute("/_authenticated/qualifications/$id")({
  loader: async ({ context, params }) => {
    const q = await context.queryClient.ensureQueryData(myQualificationQuery);
    if (!q || q.id !== params.id) throw notFound();
  },
  component: Outlet,
});
