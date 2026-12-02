import { createFileRoute, Outlet, notFound } from "@tanstack/react-router";
import { myApplicationQuery } from "@/lib/applications-query";
export const Route = createFileRoute("/_authenticated/applications/$id")({
  loader: async ({ context, params }) => {
    const a = await context.queryClient.ensureQueryData(myApplicationQuery);
    if (!a || a.id !== params.id) throw notFound();
  },
  component: Outlet,
});
