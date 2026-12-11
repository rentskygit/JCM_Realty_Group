import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  ArrowLeft,
  Crown,
  Globe,
  LogIn,
  Mail,
  MapPin,
  Pencil,
  Phone,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getCompanyDetail, listCompanies } from "@/lib/companies.functions";
import { COMPANY_TYPES } from "@/lib/company-form";
import { formatPhone } from "@/lib/phone";
import { useSwitchCompany } from "@/hooks/useCompany";
import { COMPANY_STATUS_STYLE, CompanyDialog, toForm } from "@/components/admin/CompaniesPage";

const date = (v: string | null | undefined) =>
  v
    ? new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : "—";
const money = (v: number | null) =>
  v == null
    ? "—"
    : v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 py-2">
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <div className="break-words">{children}</div>
      </div>
    </div>
  );
}

// Ficha de una empresa (solo Super Admin): datos, dueño, equipo, propiedades y acceso a su actividad.
export function CompanyDetailPage({ id }: { id: string }) {
  const navigate = useNavigate();
  const switchCompany = useSwitchCompany();
  const load = useServerFn(getCompanyDetail);
  const loadList = useServerFn(listCompanies);
  const detail = useQuery({
    queryKey: ["companies", "detail", id],
    queryFn: () => load({ data: { id } }),
  });
  const list = useQuery({ queryKey: ["companies", "list"], queryFn: () => loadList() });
  const [editing, setEditing] = useState(false);

  if (detail.isPending) return <p className="text-muted-foreground">Loading company…</p>;
  if (detail.error || !detail.data)
    return (
      <div className="space-y-4">
        <BackLink />
        <p role="alert" className="text-destructive">
          {detail.error instanceof Error ? detail.error.message : "Couldn't load the company."}
        </p>
      </div>
    );

  const { company, members, properties } = detail.data;
  const listed = list.data?.find((c) => c.id === id);
  const owner = members.find((m) => m.isOwner);
  const address = [
    company.address,
    company.city,
    [company.state, company.zip_code].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-6">
      <BackLink />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl">{company.name}</h1>
            <Badge
              variant="outline"
              className={`capitalize ${COMPANY_STATUS_STYLE[company.status] ?? ""}`}
            >
              {company.status}
            </Badge>
            {company.is_operator && <Badge variant="outline">Operator</Badge>}
          </div>
          <p className="mt-1 text-muted-foreground">
            {COMPANY_TYPES[company.type as keyof typeof COMPANY_TYPES] ?? company.type} · Since{" "}
            {date(company.created_at)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to="/admin/company-activity" search={{ company: id, range: "30" }}>
              <Activity /> Activity dashboard
            </Link>
          </Button>
          <Button variant="outline" disabled={!listed} onClick={() => setEditing(true)}>
            <Pencil /> Edit
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              void switchCompany(id).then(() => navigate({ to: "/admin/properties", search: {} }))
            }
          >
            <LogIn /> Open as this company
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Company information">
          <div className="divide-y divide-border">
            <Row icon={<Mail className="size-4" />} label="Email">
              {company.email ? (
                <a className="underline-offset-4 hover:underline" href={`mailto:${company.email}`}>
                  {company.email}
                </a>
              ) : (
                "—"
              )}
            </Row>
            <Row icon={<Phone className="size-4" />} label="Phone">
              {formatPhone(company.phone)}
            </Row>
            <Row icon={<Globe className="size-4" />} label="Website">
              {company.website ? (
                <a
                  className="underline-offset-4 hover:underline"
                  href={company.website}
                  target="_blank"
                  rel="noreferrer"
                >
                  {company.website.replace(/^https?:\/\//, "")}
                </a>
              ) : (
                "—"
              )}
            </Row>
            <Row icon={<MapPin className="size-4" />} label="Address">
              {address || "—"}
            </Row>
          </div>
        </Panel>
        <Panel title="Owner">
          {owner ? (
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground">
                {owner.name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-medium">
                  <Crown className="size-4 text-warning-foreground" /> {owner.name}
                </p>
                <p className="text-sm text-muted-foreground">{owner.email ?? "—"}</p>
                <p className="text-sm text-muted-foreground">{formatPhone(owner.phone)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Owner since {date(owner.since)}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground">
              This company has no owner yet. Use Edit to assign one.
            </p>
          )}
        </Panel>
      </div>

      <Panel title={`Team (${members.length})`}>
        {members.length ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {["Name", "Email", "Phone", "Role", "Status", "Since"].map((h) => (
                    <TableHead key={h}>{h}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="font-medium">
                      {m.name}
                      {m.isOwner && (
                        <Crown
                          className="ml-2 inline size-4 text-warning-foreground"
                          aria-label="Owner"
                        />
                      )}
                    </TableCell>
                    <TableCell>{m.email ?? "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatPhone(m.phone)}</TableCell>
                    <TableCell className="capitalize">{m.role.replace(/_/g, " ")}</TableCell>
                    <TableCell className="capitalize">{m.status}</TableCell>
                    <TableCell>{date(m.since)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <p className="text-muted-foreground">No team members yet.</p>
        )}
      </Panel>

      <Panel title={`Properties (${properties.length})`}>
        {properties.length ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {["Property", "City", "Rent", "Status", "Views", "Published"].map((h) => (
                    <TableHead key={h}>{h}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {properties.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">
                      {p.address} — {p.unit_type}
                    </TableCell>
                    <TableCell>{p.city ?? "—"}</TableCell>
                    <TableCell className="tabular-nums">{money(p.rent)}</TableCell>
                    <TableCell className="capitalize">{p.status}</TableCell>
                    <TableCell className="tabular-nums">{p.views_count ?? 0}</TableCell>
                    <TableCell>{date(p.created_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <p className="text-muted-foreground">
            This company hasn&apos;t published properties yet.
          </p>
        )}
      </Panel>

      {editing && listed && (
        <CompanyDialog initial={toForm(listed)} onClose={() => setEditing(false)} />
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Button asChild variant="ghost" size="sm" className="-ml-3">
      <Link to="/admin/companies">
        <ArrowLeft /> Back to companies
      </Link>
    </Button>
  );
}
