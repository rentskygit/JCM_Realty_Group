import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, CalendarDays, FileCheck2, History, Search, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatTiles } from "@/components/dashboard/ReportCharts";
import { useAuth } from "@/hooks/useAuth";
import {
  ACTIVITY_RANGES,
  getCompanyActivity,
  type ActivityEvent,
  type ActivityInput,
} from "@/lib/company-activity.functions";
import { formatPhone } from "@/lib/phone";

const when = (v: string) =>
  new Date(v).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const STAGE: Record<string, string> = {
  new: "New",
  qualified: "Qualified",
  showing: "Showing",
  application: "Application",
  approved: "Approved",
  rejected: "Rejected",
  rented: "Rented",
};
const APP: Record<string, { label: string; className: string }> = {
  sent: {
    label: "Waiting for owner",
    className: "border-warning-border bg-warning text-warning-foreground",
  },
  approved: { label: "Approved", className: "border-success/30 bg-success/10 text-success" },
  rejected: {
    label: "Rejected",
    className: "border-destructive/30 bg-destructive/10 text-destructive",
  },
  withdrawn: { label: "Withdrawn", className: "text-muted-foreground" },
};
const KIND: Record<ActivityEvent["kind"], { label: string; icon: ReactNode }> = {
  showing: { label: "Showing", icon: <CalendarDays className="size-4" /> },
  status: { label: "Client stage", icon: <UserRound className="size-4" /> },
  application: { label: "Application", icon: <FileCheck2 className="size-4" /> },
  audit: { label: "Company log", icon: <History className="size-4" /> },
};

// Trazabilidad de una empresa: lo que pasa con sus propiedades y quién interactúa con ellas.
export function CompanyActivityPage({ search }: { search: ActivityInput }) {
  const navigate = useNavigate({ from: "/admin/company-activity" });
  const { isSuperAdmin } = useAuth();
  const load = useServerFn(getCompanyActivity);
  const activity = useQuery({
    queryKey: ["company-activity", search.company ?? null, search.range],
    queryFn: () => load({ data: search }),
  });
  const [kind, setKind] = useState<"all" | ActivityEvent["kind"]>("all");
  const [term, setTerm] = useState("");

  const data = activity.data && !activity.data.needsCompany ? activity.data : null;
  const q = term.trim().toLowerCase();
  const events = (data?.timeline ?? []).filter(
    (e) =>
      (kind === "all" || e.kind === kind) &&
      (!q ||
        [e.title, e.client, e.property, e.by, e.detail].some((v) => v?.toLowerCase().includes(q))),
  );

  return (
    <div className="space-y-6">
      {isSuperAdmin && search.company && (
        <Button asChild variant="ghost" size="sm" className="-ml-3">
          <Link to="/admin/companies/$id" params={{ id: search.company }}>
            <ArrowLeft /> Back to company
          </Link>
        </Button>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl">
            {data ? `${data.company.name} — Activity` : "Company activity"}
          </h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Everything that happens with the company&apos;s properties: views, showings, client
            stages, applications and decisions.
          </p>
        </div>
        <div className="w-48">
          <Select
            value={search.range}
            onValueChange={(range) =>
              void navigate({
                search: (prev) => ({ ...prev, range: range as ActivityInput["range"] }),
              })
            }
          >
            <SelectTrigger aria-label="Period" className="h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(ACTIVITY_RANGES).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {activity.isPending ? (
        <p className="text-muted-foreground">Loading activity…</p>
      ) : activity.error ? (
        <p role="alert" className="text-destructive">
          {activity.error instanceof Error ? activity.error.message : "Couldn't load the activity."}
        </p>
      ) : !data ? (
        <p className="rounded-lg border border-border p-6 text-muted-foreground">
          Select a company in <strong>Viewing</strong> (top bar) or open one from{" "}
          <Link to="/admin/companies" className="underline underline-offset-4">
            Companies
          </Link>
          .
        </p>
      ) : (
        <>
          <StatTiles
            stats={[
              {
                label: "Properties",
                value: data.kpis.properties,
                hint: `${data.kpis.active} active · ${data.kpis.rented} rented`,
              },
              { label: "Property views", value: data.kpis.views },
              {
                label: "Showings",
                value: data.kpis.showings,
                hint: `${data.kpis.completedShowings} completed`,
              },
              { label: "Interested clients", value: data.kpis.clients },
              { label: "Applications received", value: data.kpis.applications },
              { label: "Waiting for decision", value: data.kpis.pending },
              { label: "Approved", value: data.kpis.approved },
              { label: "Rejected", value: data.kpis.rejected },
            ]}
          />

          <Tabs defaultValue="timeline">
            <TabsList className="h-auto w-full justify-start overflow-x-auto sm:w-auto">
              <TabsTrigger value="timeline" className="px-4">
                History
              </TabsTrigger>
              <TabsTrigger value="clients" className="px-4">
                Clients ({data.clients.length})
              </TabsTrigger>
              <TabsTrigger value="properties" className="px-4">
                Properties ({data.properties.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="timeline" className="mt-5 space-y-4">
              <div className="flex flex-wrap gap-3">
                <div className="relative w-full max-w-sm">
                  <Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" />
                  <Input
                    aria-label="Search history"
                    placeholder="Search client, property or person"
                    className="h-11 pl-9"
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                  />
                </div>
                <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
                  <SelectTrigger aria-label="Type of movement" className="h-11 w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All movements</SelectItem>
                    {Object.entries(KIND).map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {events.length ? (
                <ol className="divide-y divide-border rounded-lg border border-border">
                  {events.map((e) => (
                    <li key={e.id} className="flex gap-3 p-4">
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                        {KIND[e.kind].icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium first-letter:uppercase">{e.title}</p>
                        <p className="text-sm text-muted-foreground">
                          {[e.client && `Client: ${e.client}`, e.property, e.by && `By ${e.by}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        {e.detail && <p className="mt-1 text-sm">{e.detail}</p>}
                      </div>
                      <time className="shrink-0 text-xs text-muted-foreground" dateTime={e.at}>
                        {when(e.at)}
                      </time>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-muted-foreground">No movements in this period.</p>
              )}
              {data.truncated && (
                <p className="text-xs text-muted-foreground">
                  Showing the latest 300 movements. Choose a shorter period to see older details.
                </p>
              )}
            </TabsContent>

            <TabsContent value="clients" className="mt-5">
              <div className="overflow-x-auto border-y border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {[
                        "Client",
                        "Phone",
                        "Properties",
                        "Views",
                        "Showings",
                        "Stage",
                        "Application",
                        "Last activity",
                      ].map((h) => (
                        <TableHead key={h}>{h}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.clients.length ? (
                      data.clients.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell>
                            <p className="font-medium">{c.name}</p>
                            <p className="text-xs text-muted-foreground">{c.email ?? "—"}</p>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {formatPhone(c.phone)}
                          </TableCell>
                          <TableCell className="max-w-64 text-sm">
                            {c.properties.join("; ") || "—"}
                          </TableCell>
                          <TableCell className="tabular-nums">{c.views}</TableCell>
                          <TableCell className="tabular-nums">{c.showings}</TableCell>
                          <TableCell>{c.stage ? (STAGE[c.stage] ?? c.stage) : "—"}</TableCell>
                          <TableCell>
                            {c.application ? (
                              <Badge
                                variant="outline"
                                className={APP[c.application]?.className ?? ""}
                              >
                                {APP[c.application]?.label ?? c.application}
                              </Badge>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-sm">
                            {c.lastActivity ? when(c.lastActivity) : "—"}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                          No signed-in clients interacted with these properties in this period.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Anonymous visitors count in the views total but don&apos;t appear in this list.
              </p>
            </TabsContent>

            <TabsContent value="properties" className="mt-5">
              <div className="overflow-x-auto border-y border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {[
                        "Property",
                        "Status",
                        "Views (period)",
                        "Views (total)",
                        "Showings",
                        "Applications",
                      ].map((h) => (
                        <TableHead key={h}>{h}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.properties.length ? (
                      data.properties.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell className="font-medium">
                            {p.label}
                            {p.city && (
                              <span className="block text-xs font-normal text-muted-foreground">
                                {p.city}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="capitalize">{p.status}</TableCell>
                          <TableCell className="tabular-nums">{p.views}</TableCell>
                          <TableCell className="tabular-nums">{p.totalViews}</TableCell>
                          <TableCell className="tabular-nums">{p.showings}</TableCell>
                          <TableCell className="tabular-nums">
                            {p.applications}
                            {p.approved && (
                              <Badge
                                variant="outline"
                                className={`ml-2 ${APP.approved!.className}`}
                              >
                                Approved
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                          This company has no properties yet.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
