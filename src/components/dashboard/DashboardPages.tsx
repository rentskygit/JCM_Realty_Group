import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Circle,
  FileCheck2,
  FileText,
  Filter,
  Home,
  Loader2,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { useAuth } from "@/hooks/useAuth";
import { getDashboardReport, listMyReportSections } from "@/lib/dashboard.functions";
import { getMyProgress, type ProgressStep } from "@/lib/client-progress.functions";
import { formatShowing } from "@/lib/showings";
import {
  REPORT_SECTIONS,
  daysAgoISO,
  todayISO,
  type ReportKey,
  type ReportSearch,
} from "@/lib/dashboard";
import { ChartCard, StatTiles } from "@/components/dashboard/ReportCharts";
import { cn } from "@/lib/utils";

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">{children}</main>
      <SiteFooter />
    </div>
  );
}

const PRESETS = [
  { label: "Last 7 days", days: 6 },
  { label: "Last 30 days", days: 29 },
  { label: "Last 90 days", days: 89 },
  { label: "Last 12 months", days: 364 },
] as const;

const formatDay = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

// ---------- Filtro: una celda por cada permiso del usuario ----------
// ---------- Panel del cliente: su avance paso a paso ----------
type Dest = "/profile" | "/qualifications" | "/showings" | "/applications" | "/apartments";
function GoLink({
  to,
  className,
  children,
}: {
  to: Dest;
  className?: string;
  children: ReactNode;
}) {
  if (to === "/showings")
    return (
      <Link to="/showings" search={{ page: 1 }} className={className}>
        {children}
      </Link>
    );
  return (
    <Link to={to} className={className}>
      {children}
    </Link>
  );
}
const STEPS: { key: ProgressStep; title: string; Icon: typeof Home; to: Dest | null }[] = [
  { key: "account", title: "Account created", Icon: UserCheck, to: "/profile" },
  { key: "qualification", title: "Qualification", Icon: FileCheck2, to: "/qualifications" },
  { key: "showing", title: "Showing", Icon: CalendarDays, to: "/showings" },
  { key: "application", title: "Application", Icon: FileText, to: "/applications" },
  { key: "decision", title: "Approved", Icon: Home, to: null },
];

function ClientProgressPanel() {
  const load = useServerFn(getMyProgress);
  const progress = useQuery({ queryKey: ["dashboard", "my-progress"], queryFn: () => load() });
  if (progress.isPending)
    return (
      <p className="mt-10 flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <Loader2 className="size-4 animate-spin" /> Loading your progress…
      </p>
    );
  if (progress.isError || !progress.data)
    return (
      <div className="mt-10 rounded-lg border border-border bg-card p-6 text-center">
        <p>This section couldn't be loaded.</p>
        <Button variant="outline" className="mt-4" onClick={() => void progress.refetch()}>
          Try again
        </Button>
      </div>
    );
  const p = progress.data;
  const done = new Set(p.completed);
  const percent = Math.round((p.completed.length / STEPS.length) * 100);
  return (
    <div className="mt-8 space-y-6">
      {/* Avance general */}
      <section
        className="rounded-lg border border-border bg-card p-5 sm:p-6"
        aria-label="Your progress"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Your progress</h2>
          <span className="rounded-full border border-border px-3 py-1 text-sm">
            Status: <strong>{p.status.label}</strong>
          </span>
        </div>
        <div
          className="mt-4 h-2 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progress"
        >
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
        <ol className="mt-5 grid gap-3 sm:grid-cols-5">
          {STEPS.map((step, i) => {
            const complete = done.has(step.key);
            const current = !complete && p.next.step === step.key;
            const body = (
              <>
                <span className="flex items-center gap-2">
                  {complete ? (
                    <CheckCircle2 className="size-5 shrink-0 text-primary" aria-hidden="true" />
                  ) : (
                    <Circle
                      className={cn(
                        "size-5 shrink-0",
                        current ? "text-primary" : "text-muted-foreground",
                      )}
                      aria-hidden="true"
                    />
                  )}
                  <span className="text-xs text-muted-foreground">Step {i + 1}</span>
                </span>
                <span className="mt-2 flex items-center gap-2 font-medium">
                  <step.Icon className="size-4 shrink-0" aria-hidden="true" />
                  {step.title}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {complete ? "Completed" : current ? "Next step" : "Pending"}
                </span>
              </>
            );
            const className = cn(
              "block h-full rounded-lg border p-3 text-sm",
              complete
                ? "border-primary/40 bg-primary/5"
                : current
                  ? "border-primary"
                  : "border-border",
            );
            return (
              <li key={step.key}>
                {step.to ? (
                  <GoLink to={step.to} className={cn(className, "hover:border-primary")}>
                    {body}
                  </GoLink>
                ) : (
                  <div className={className}>{body}</div>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      {/* Siguiente paso */}
      <section
        className="rounded-lg border border-primary bg-card p-5 sm:p-6"
        aria-label="Next step"
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">
          {p.next.step === "done" ? "All done" : "Next step"}
        </p>
        <h2 className="mt-1 text-xl font-semibold">{p.next.title}</h2>
        <p className="mt-2 text-muted-foreground">{p.next.text}</p>
        {p.next.to && p.next.cta && (
          <Button asChild className="mt-4">
            <GoLink to={p.next.to}>
              {p.next.cta} <ArrowRight className="size-4" />
            </GoLink>
          </Button>
        )}
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Próximos showings */}
        <section
          className="rounded-lg border border-border bg-card p-5 sm:p-6"
          aria-label="Upcoming showings"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Upcoming showings</h2>
            <Link to="/showings" search={{ page: 1 }} className="text-sm underline">
              See all
            </Link>
          </div>
          {p.showings.upcoming.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              {p.qualification.done
                ? "No upcoming showings. Open any apartment to schedule one."
                : "Complete your qualification to schedule showings."}
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {p.showings.upcoming.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-medium">{formatShowing(s.date, s.time)}</p>
                    {s.slug ? (
                      <Link
                        to="/apartments/$slug"
                        params={{ slug: s.slug }}
                        className="text-muted-foreground underline"
                      >
                        {s.property}
                      </Link>
                    ) : (
                      <p className="text-muted-foreground">{s.property}</p>
                    )}
                  </div>
                  <span className="rounded-full border border-border px-2 py-0.5 text-xs capitalize">
                    {s.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Mis formularios */}
        <section
          className="rounded-lg border border-border bg-card p-5 sm:p-6"
          aria-label="My forms"
        >
          <h2 className="font-semibold">My forms</h2>
          <ul className="mt-3 divide-y divide-border text-sm">
            <li className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">Qualification</p>
                <p className="text-muted-foreground">
                  {p.qualification.done
                    ? `Sent${p.qualification.voucher ? " · voucher" : ""}${p.qualification.updatedAt ? ` · updated ${formatDate(p.qualification.updatedAt)}` : ""}`
                    : p.qualification.draft
                      ? "In progress (saved)"
                      : "Not started"}
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link to="/qualifications">{p.qualification.done ? "View" : "Open"}</Link>
              </Button>
            </li>
            <li className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">Rental application</p>
                <p className="text-muted-foreground">
                  {p.application.done
                    ? `Sent${p.application.updatedAt ? ` · updated ${formatDate(p.application.updatedAt)}` : ""}`
                    : "Not started"}
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link to="/applications">{p.application.done ? "View" : "Open"}</Link>
              </Button>
            </li>
            <li className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">Showings</p>
                <p className="text-muted-foreground">{p.showings.total} scheduled in total</p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link to="/showings" search={{ page: 1 }}>
                  View
                </Link>
              </Button>
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export function DashboardFilterPage({ initial }: { initial: ReportSearch }) {
  const { profile } = useAuth();
  // Cliente "puro" (sin otro rol): en lugar de reportes ve su avance
  const isClient = (profile?.role ?? "client")
    .split(",")
    .map((r) => r.trim())
    .every((r) => !r || r === "client");
  const navigate = useNavigate();
  const listSections = useServerFn(listMyReportSections);
  const sections = useQuery({ queryKey: ["dashboard", "sections"], queryFn: () => listSections() });
  const [selected, setSelected] = useState<ReportKey[]>(initial.modules);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const available = sections.data ?? [];
  const chosen = selected.filter((k) => available.includes(k));
  const rangeError = from > to ? "The start date must be before the end date." : "";

  function toggle(key: ReportKey, on: boolean) {
    setSelected((s) => (on ? [...new Set([...s, key])] : s.filter((k) => k !== key)));
  }

  return (
    <Shell>
      <h1 className="text-3xl">Dashboard</h1>
      <p className="mt-2 text-muted-foreground">
        Welcome back{profile?.name ? `, ${profile.name}` : ""}.
        {isClient ? (
          " Here's where you are in your rental process."
        ) : (
          <>
            {" "}
            Choose what you want to see and press <strong>Filter</strong> to open the report.
          </>
        )}
      </p>

      {sections.isPending ? (
        <p className="mt-10 flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2 className="size-4 animate-spin" /> Loading your permissions…
        </p>
      ) : !available.length && isClient ? (
        <ClientProgressPanel />
      ) : !available.length ? (
        <div className="mt-10 rounded-lg border border-border bg-card p-8 text-center">
          <BarChart3 className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 font-medium">There are no reports available for your account.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Button asChild variant="outline">
              <Link to="/qualifications">My Qualification</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/applications">My Application</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/showings" search={{ page: 1 }}>
                My Showings
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="mt-8 overflow-hidden rounded-lg border border-border bg-card"
          onSubmit={(e) => {
            e.preventDefault();
            if (!chosen.length || rangeError) return;
            void navigate({
              to: "/dashboard/report",
              search: { modules: chosen.join(","), from, to },
            });
          }}
        >
          <div className="border-b border-border p-5 sm:p-6">
            <h2 className="mb-4 font-semibold">Date range</h2>
            <div className="flex flex-wrap items-end gap-4">
              <div className="space-y-2">
                <Label htmlFor="report-from">From</Label>
                <Input
                  id="report-from"
                  type="date"
                  className="h-11 w-44"
                  value={from}
                  max={todayISO()}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="report-to">To</Label>
                <Input
                  id="report-to"
                  type="date"
                  className="h-11 w-44"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((p) => {
                  const active = from === daysAgoISO(p.days) && to === todayISO();
                  return (
                    <button
                      key={p.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setFrom(daysAgoISO(p.days));
                        setTo(todayISO());
                      }}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-sm",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border hover:border-primary",
                      )}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>
            {rangeError && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {rangeError}
              </p>
            )}
          </div>

          <div className="p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <h2 className="font-semibold">Modules</h2>
              <span className="text-sm text-muted-foreground">
                {chosen.length} of {available.length} selected
              </span>
              <div className="ml-auto flex gap-3 text-sm">
                <button
                  type="button"
                  className="underline-offset-2 hover:underline"
                  onClick={() => setSelected(available)}
                >
                  Select all
                </button>
                <button
                  type="button"
                  className="underline-offset-2 hover:underline"
                  onClick={() => setSelected([])}
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {available.map((key) => {
                const s = REPORT_SECTIONS[key];
                const on = chosen.includes(key);
                return (
                  <label
                    key={key}
                    htmlFor={`report-${key}`}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors",
                      on ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40",
                    )}
                  >
                    <Checkbox
                      id={`report-${key}`}
                      checked={on}
                      onCheckedChange={(v) => toggle(key, v === true)}
                      className="mt-0.5"
                    />
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 font-medium">
                        <i className={`bi ${s.icon} text-brand-blue`} aria-hidden="true" />
                        {s.label}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {s.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-border bg-muted/30 p-5 sm:px-6">
            <Button type="submit" size="lg" disabled={!chosen.length || Boolean(rangeError)}>
              <Filter /> Filter
            </Button>
            {!chosen.length && (
              <span className="text-sm text-muted-foreground">Select at least one module.</span>
            )}
          </div>
        </form>
      )}
    </Shell>
  );
}

// ---------- Reporte con gráficas ----------
export function DashboardReportPage({ search }: { search: ReportSearch }) {
  const getReport = useServerFn(getDashboardReport);
  const report = useQuery({
    queryKey: ["dashboard", "report", search],
    queryFn: () =>
      getReport({ data: { modules: search.modules, from: search.from, to: search.to } }),
    enabled: search.modules.length > 0,
  });

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <Button asChild variant="ghost" size="sm" className="-ml-3">
          <Link
            to="/dashboard"
            search={{ modules: search.modules.join(","), from: search.from, to: search.to }}
          >
            <ArrowLeft /> Change filters
          </Link>
        </Button>
      </div>
      <h1 className="mt-2 text-3xl">Report</h1>
      <p className="mt-1 text-muted-foreground">
        {formatDay(search.from)} – {formatDay(search.to)}
      </p>

      {!search.modules.length ? (
        <p className="mt-10 text-sm text-muted-foreground">
          No modules selected.{" "}
          <Link to="/dashboard" className="underline">
            Go back to the filter
          </Link>
          .
        </p>
      ) : report.isPending ? (
        <p className="mt-10 flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2 className="size-4 animate-spin" /> Building your report…
        </p>
      ) : report.error || !report.data ? (
        <p role="alert" className="mt-10 text-sm text-destructive">
          Couldn't build the report. Please try again.
        </p>
      ) : (
        <div className="mt-8 space-y-10">
          {report.data.denied.length > 0 && (
            <p className="rounded-md border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
              Some modules were skipped because you don't have access to them.
            </p>
          )}
          <nav aria-label="Report sections" className="flex flex-wrap gap-2">
            {report.data.sections.map((s) => (
              <a
                key={s.key}
                href={`#report-${s.key}`}
                className="rounded-full border border-border px-3 py-1 text-sm hover:border-primary"
              >
                {REPORT_SECTIONS[s.key].label}
              </a>
            ))}
          </nav>
          {report.data.sections.map((section) => {
            const meta = REPORT_SECTIONS[section.key];
            return (
              <section
                key={section.key}
                id={`report-${section.key}`}
                className="scroll-mt-24 rounded-lg border border-border bg-card p-5 sm:p-6"
              >
                <header className="mb-5 flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-md bg-muted text-brand-blue">
                    <i className={`bi ${meta.icon}`} aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-xl font-bold">{meta.label}</h2>
                    <p className="text-sm text-muted-foreground">{meta.description}</p>
                  </div>
                </header>
                {!section.stats.length && !section.charts.length ? (
                  <p className="text-sm text-muted-foreground">This section couldn't be loaded.</p>
                ) : (
                  <div className="space-y-5">
                    <StatTiles stats={section.stats} />
                    <div className="grid gap-5 lg:grid-cols-2">
                      {section.charts.map((chart) => (
                        <ChartCard key={chart.title} chart={chart} />
                      ))}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </Shell>
  );
}
