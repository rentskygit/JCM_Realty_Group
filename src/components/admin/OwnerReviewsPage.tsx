import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Check, Eye, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApplicationDetails } from "@/components/applications/ApplicationDetails";
import { ApplicationDocuments } from "@/components/applications/ApplicationDocuments";
import { CompanyCell } from "@/components/admin/CompanySwitcher";
import {
  decideOwnerReview,
  getOwnerReview,
  listOwnerReviews,
  type OwnerReview,
  type ReviewStatus,
} from "@/lib/owner-reviews.functions";
import type { AppData } from "@/lib/forms/application-schema";
import { formatPhone } from "@/lib/phone";

export const REVIEW_LABEL: Record<ReviewStatus, { label: string; className: string }> = {
  sent: {
    label: "Waiting for decision",
    className: "border-warning-border bg-warning text-warning-foreground",
  },
  approved: { label: "Approved", className: "border-success/30 bg-success/10 text-success" },
  rejected: {
    label: "Rejected",
    className: "border-destructive/30 bg-destructive/10 text-destructive",
  },
  withdrawn: { label: "Withdrawn by JCM", className: "text-muted-foreground" },
};
export function ReviewBadge({ status }: { status: ReviewStatus }) {
  const s = REVIEW_LABEL[status];
  return (
    <Badge variant="outline" className={s.className}>
      {s.label}
    </Badge>
  );
}
const when = (v: string | null) =>
  v
    ? new Date(v).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";
const money = (v: number | null) =>
  v == null
    ? "—"
    : v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export type ReviewFilter = ReviewStatus | "all";

// Dueño de la propiedad: aplicaciones que JCM le envió para decidir.
export function OwnerReviewsPage({ status }: { status: ReviewFilter }) {
  const navigate = useNavigate({ from: "/admin/owner-reviews" });
  const load = useServerFn(listOwnerReviews);
  const reviews = useQuery({
    queryKey: ["owner-reviews", "list", status],
    queryFn: () => load({ data: { status } }),
  });
  const all = reviews.data?.allCompanies ?? false;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl">Application reviews</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            JCM Realty Group reviews every applicant and sends you the ones for your properties.
            Open each application to see the full form and documents, then approve or reject it.
          </p>
        </div>
        <div className="w-56">
          <Select
            value={status}
            onValueChange={(v) => void navigate({ search: { status: v as ReviewFilter } })}
          >
            <SelectTrigger aria-label="Status" className="h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sent">Waiting for decision</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="withdrawn">Withdrawn by JCM</SelectItem>
              <SelectItem value="all">All</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="mt-6 overflow-x-auto border-y border-border">
        <Table>
          <TableHeader>
            <TableRow>
              {[
                "Applicant",
                "Property",
                ...(all ? ["Company"] : []),
                "Sent by JCM",
                "Status",
                "",
              ].map((h, i) => (
                <TableHead key={`${h}-${i}`}>{h}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {reviews.isPending ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  Loading applications…
                </TableCell>
              </TableRow>
            ) : reviews.error ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-destructive">
                  {reviews.error instanceof Error
                    ? reviews.error.message
                    : "Couldn't load applications."}
                </TableCell>
              </TableRow>
            ) : !reviews.data?.rows.length ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  No applications here.
                </TableCell>
              </TableRow>
            ) : (
              reviews.data.rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <p className="font-medium">{r.client.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {[r.client.email, r.client.phone ? formatPhone(r.client.phone) : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </TableCell>
                  <TableCell>{r.property}</TableCell>
                  {all && (
                    <TableCell>
                      <CompanyCell name={r.companyName} />
                    </TableCell>
                  )}
                  <TableCell className="whitespace-nowrap text-sm">
                    {when(r.sentAt)}
                    <span className="block text-xs text-muted-foreground">{r.sentBy}</span>
                  </TableCell>
                  <TableCell>
                    <ReviewBadge status={r.status} />
                  </TableCell>
                  <TableCell>
                    <Button asChild size="sm" variant={r.status === "sent" ? "default" : "outline"}>
                      <Link to="/admin/owner-reviews/$id" params={{ id: r.id }}>
                        <Eye /> {r.status === "sent" ? "Review" : "View"}
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export function OwnerReviewDetailPage({ id }: { id: string }) {
  const load = useServerFn(getOwnerReview);
  const review = useQuery({
    queryKey: ["owner-reviews", "detail", id],
    queryFn: () => load({ data: { id } }),
  });
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);

  const back = (
    <Button asChild variant="ghost" size="sm" className="-ml-3">
      <Link to="/admin/owner-reviews" search={{ status: "sent" }}>
        <ArrowLeft /> Back to application reviews
      </Link>
    </Button>
  );
  if (review.isPending) return <p className="text-muted-foreground">Loading application…</p>;
  if (review.error || !review.data)
    return (
      <div className="space-y-4">
        {back}
        <p role="alert" className="text-destructive">
          {review.error instanceof Error ? review.error.message : "Couldn't load the application."}
        </p>
      </div>
    );
  const { review: r, application } = review.data;
  const appData =
    application?.data && typeof application.data === "object" && !Array.isArray(application.data)
      ? (application.data as AppData)
      : null;

  return (
    <div className="space-y-6">
      {back}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl">{r.client.name}</h1>
            <ReviewBadge status={r.status} />
          </div>
          <p className="mt-1 text-muted-foreground">
            {r.property} · Rent {money(r.rent)}
          </p>
        </div>
        {r.status === "sent" && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="text-destructive"
              onClick={() => setDecision("rejected")}
            >
              <X /> Reject
            </Button>
            <Button onClick={() => setDecision("approved")}>
              <Check /> Approve
            </Button>
          </div>
        )}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="order-2 min-w-0 space-y-8 lg:order-1">
          {appData ? (
            <section aria-label="Application">
              <h2 className="mb-3 text-xl">Rental application</h2>
              <ApplicationDetails data={appData} />
            </section>
          ) : (
            <p className="text-muted-foreground">The application form isn&apos;t available.</p>
          )}
          <ApplicationDocuments userId={r.clientId} readOnly title="Applicant documents" />
        </div>
        <aside className="order-1 space-y-4 rounded-lg border border-border p-5 text-sm lg:order-2">
          <div>
            <p className="text-xs text-muted-foreground">Contact</p>
            <p>{r.client.email ?? "—"}</p>
            <p>{formatPhone(r.client.phone)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Sent by JCM</p>
            <p>
              {r.sentBy} · {when(r.sentAt)}
            </p>
          </div>
          {r.jcmNote && (
            <div>
              <p className="text-xs text-muted-foreground">Note from JCM</p>
              <p className="whitespace-pre-wrap">{r.jcmNote}</p>
            </div>
          )}
          {r.decidedAt && (
            <div>
              <p className="text-xs text-muted-foreground">Decision</p>
              <p>
                {REVIEW_LABEL[r.status].label} by {r.decidedBy ?? "Owner"} · {when(r.decidedAt)}
              </p>
              {r.ownerNote && <p className="mt-1 whitespace-pre-wrap">{r.ownerNote}</p>}
            </div>
          )}
        </aside>
      </div>

      {decision && (
        <DecisionDialog review={r} decision={decision} onClose={() => setDecision(null)} />
      )}
    </div>
  );
}

function DecisionDialog({
  review,
  decision,
  onClose,
}: {
  review: OwnerReview;
  decision: "approved" | "rejected";
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const decide = useServerFn(decideOwnerReview);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const error =
    decision === "rejected" && note.trim().length < 3
      ? "Write the reason for the rejection."
      : note.length > 2000
        ? "The note can have at most 2000 characters."
        : null;

  async function confirm() {
    setTried(true);
    if (error) return;
    setSaving(true);
    try {
      await decide({ data: { id: review.id, decision, note } });
      toast.success(
        decision === "approved"
          ? "Application approved. JCM was notified."
          : "Application rejected.",
      );
      await qc.invalidateQueries({ queryKey: ["owner-reviews"] });
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the decision.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {decision === "approved" ? "Approve application" : "Reject application"}
          </DialogTitle>
          <DialogDescription>
            {decision === "approved"
              ? `${review.client.name} will be approved for ${review.property}. Other applicants for this property can't be approved afterwards.`
              : `${review.client.name} won't be approved for ${review.property}. JCM will see your reason.`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="decision-note">
            {decision === "approved" ? "Note for JCM (optional)" : "Reason"}
          </Label>
          <Textarea
            id="decision-note"
            rows={4}
            maxLength={2000}
            value={note}
            aria-invalid={Boolean(tried && error)}
            onChange={(e) => setNote(e.target.value)}
          />
          {tried && error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={decision === "approved" ? "default" : "destructive"}
            disabled={saving}
            onClick={() => void confirm()}
          >
            {saving ? "Saving…" : decision === "approved" ? "Approve" : "Reject"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
