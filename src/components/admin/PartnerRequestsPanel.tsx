import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Building2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CompanyDialog } from "@/components/admin/CompaniesPage";
import { listPartnerInquiries, updatePartnerInquiry } from "@/lib/partners.functions";
import { INQUIRY_STATUSES, PARTNER_TYPES } from "@/lib/partners";
import { formatPhone } from "@/lib/phone";
import { EMPTY_COMPANY, type CompanyForm } from "@/lib/company-form";

type Request = Awaited<ReturnType<typeof listPartnerInquiries>>[number];
type Status = keyof typeof INQUIRY_STATUSES;

const STYLE: Record<Status, string> = {
  new: "border-warning-border bg-warning text-warning-foreground",
  contacted: "border-brand-blue/20 bg-brand-blue/10 text-brand-blue",
  converted: "border-success/30 bg-success/10 text-success",
  dismissed: "text-muted-foreground",
};
const when = (v: string) =>
  new Date(v).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

// Super Admin: solicitudes enviadas desde la página pública /partners.
export function PartnerRequestsPanel() {
  const qc = useQueryClient();
  const load = useServerFn(listPartnerInquiries);
  const update = useServerFn(updatePartnerInquiry);
  const requests = useQuery({
    queryKey: ["partner-requests"],
    queryFn: () => load(),
    retry: false,
  });
  const [filter, setFilter] = useState<Status | "all">("new");
  const [creating, setCreating] = useState<Request | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function setStatus(id: string, status: Status, companyId?: string) {
    setBusy(id);
    try {
      await update({ data: { id, status, ...(companyId ? { companyId } : {}) } });
      await qc.invalidateQueries({ queryKey: ["partner-requests"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't update the request.");
    } finally {
      setBusy(null);
    }
  }

  const rows = (requests.data ?? []).filter((r) => filter === "all" || r.status === filter);
  const prefill = (r: Request): CompanyForm => ({
    ...EMPTY_COMPANY,
    name: r.company_name,
    type: r.company_type as CompanyForm["type"],
    email: r.email,
    phone: r.phone,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Requests sent from the public page{" "}
          <Link to="/partners" className="underline underline-offset-4">
            Partner with us
          </Link>
          . Contact the company, then create it here; the owner must have an account on the website.
        </p>
        <Select value={filter} onValueChange={(v) => setFilter(v as Status | "all")}>
          <SelectTrigger aria-label="Filter requests" className="h-11 w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(INQUIRY_STATUSES).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
            <SelectItem value="all">All</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {requests.isPending ? (
        <p className="text-muted-foreground">Loading requests…</p>
      ) : requests.error ? (
        <p role="alert" className="text-destructive">
          {requests.error instanceof Error ? requests.error.message : "Couldn't load requests."}
        </p>
      ) : !rows.length ? (
        <p className="rounded-lg border border-border p-6 text-muted-foreground">
          No requests here.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {rows.map((r) => (
            <li key={r.id} className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-lg font-semibold">{r.company_name}</p>
                  <Badge variant="outline" className={STYLE[r.status as Status] ?? ""}>
                    {INQUIRY_STATUSES[r.status as Status] ?? r.status}
                  </Badge>
                  <Badge variant="outline">
                    {PARTNER_TYPES[r.company_type as keyof typeof PARTNER_TYPES] ?? r.company_type}
                  </Badge>
                </div>
                <p className="text-sm">
                  {r.contact_name} ·{" "}
                  <a href={`mailto:${r.email}`} className="underline-offset-4 hover:underline">
                    {r.email}
                  </a>{" "}
                  · {formatPhone(r.phone)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {[r.units ? `${r.units} units` : null, r.cities].filter(Boolean).join(" · ") ||
                    "No portfolio details"}
                </p>
                {r.message && <p className="whitespace-pre-wrap text-sm">{r.message}</p>}
                <p className="text-xs text-muted-foreground">
                  Received {when(r.created_at)}
                  {r.handledBy && r.handled_at
                    ? ` · Updated by ${r.handledBy} ${when(r.handled_at)}`
                    : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-start gap-2 lg:flex-col lg:items-stretch">
                <Button asChild variant="outline" size="sm">
                  <a
                    href={`mailto:${r.email}?subject=${encodeURIComponent("Your partnership request — JCM Realty Group")}`}
                  >
                    <Mail /> Email
                  </a>
                </Button>
                {r.status !== "converted" && (
                  <Button size="sm" onClick={() => setCreating(r)}>
                    <Building2 /> Create company
                  </Button>
                )}
                {r.company_id && (
                  <Button asChild variant="outline" size="sm">
                    <Link to="/admin/companies/$id" params={{ id: r.company_id }}>
                      View company
                    </Link>
                  </Button>
                )}
                <Select
                  value={r.status}
                  disabled={busy === r.id}
                  onValueChange={(v) => void setStatus(r.id, v as Status)}
                >
                  <SelectTrigger aria-label={`Status of ${r.company_name}`} className="h-9 w-44">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(INQUIRY_STATUSES).map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </li>
          ))}
        </ul>
      )}

      {creating && (
        <CompanyDialog
          initial={prefill(creating)}
          onClose={() => setCreating(null)}
          onSaved={(companyId) => setStatus(creating.id, "converted", companyId)}
        />
      )}
    </div>
  );
}
