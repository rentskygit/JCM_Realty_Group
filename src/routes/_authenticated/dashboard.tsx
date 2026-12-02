import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { useSuspenseQuery } from "@tanstack/react-query";
import { myQualificationQuery } from "@/lib/qualifications-query";
import { upcomingShowingsQuery } from "@/lib/showings-query";
import { myApplicationQuery } from "@/lib/applications-query";
export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — JCM Realty Group" },
      { name: "description", content: "Your JCM Realty Group rental account." },
      { property: "og:title", content: "Dashboard — JCM Realty Group" },
      { property: "og:description", content: "Your rental account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(myQualificationQuery),
      context.queryClient.ensureQueryData(upcomingShowingsQuery),
      context.queryClient.ensureQueryData(myApplicationQuery),
    ]),
});
function Dashboard() {
  const { user, profile, loading } = useAuth();
  const { data: qualification } = useSuspenseQuery(myQualificationQuery);
  const { data: upcoming } = useSuspenseQuery(upcomingShowingsQuery);
  const { data: application } = useSuspenseQuery(myApplicationQuery);
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-14">
        <h1 className="text-3xl">Welcome back, {loading ? "…" : profile?.name || "there"}</h1>
        <dl className="my-8 grid gap-4 border-y border-border py-6 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-muted-foreground">Email</dt>
            <dd className="break-all">{user?.email}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Phone</dt>
            <dd>{profile?.phone || "—"}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Role</dt>
            <dd>{profile?.role || "—"}</dd>
          </div>
        </dl>
        <div className="grid gap-4 sm:grid-cols-3">
          <Link
            to="/qualifications"
            className="rounded-lg border border-border p-6 transition-colors hover:border-copper"
          >
            <h2 className="text-lg">My Qualifications</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {qualification ? "Complete" : "Not completed"}
            </p>
          </Link>
          <Link
            to="/showings"
            search={{ page: 1 }}
            className="rounded-lg border border-border p-6 transition-colors hover:border-copper"
          >
            <h2 className="text-lg">My Showings</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {upcoming} upcoming {upcoming === 1 ? "showing" : "showings"}
            </p>
          </Link>
          <Link
            to="/applications"
            className="rounded-lg border border-border p-6 transition-colors hover:border-copper"
          >
            <h2 className="text-lg">My Applications</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {application ? "Complete" : "Not completed"}
            </p>
          </Link>
        </div>
        <Link to="/profile" className="mt-8 inline-block text-sm underline">
          Edit my profile
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}
