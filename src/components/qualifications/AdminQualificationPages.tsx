import { useRef, useState } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Eye, Pencil, ArrowLeft, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  qualificationsQuery,
  qualificationQuery,
  clientUsersQuery,
} from "@/lib/qualifications-query";
import {
  createQualification,
  updateQualification,
  checkUserQualification,
} from "@/lib/qualifications.functions";
import { qualificationFullName, type QualData } from "@/lib/forms/qualification-schema";
import {
  defaultQualificationFilters,
  type QualificationFilters,
} from "@/lib/qualification-validation";
import { QualificationWizard } from "./QualificationWizard";
import { QualificationType, qualificationDate } from "./QualificationDetails";
import { qualificationRecord } from "./QualificationPages";
import { useAuth } from "@/hooks/useAuth";
import { CompanyCell } from "@/components/admin/CompanySwitcher";
import { QualificationsSyncPanel } from "./QualificationsSyncPanel";
export function AllQualifications({ filters }: { filters: QualificationFilters }) {
  const { data } = useSuspenseQuery(qualificationsQuery(filters));
  const navigate = useNavigate();
  const [search, setSearch] = useState(filters.search);
  function filter(update: Partial<QualificationFilters>) {
    void navigate({ to: "/admin/qualifications", search: { ...filters, ...update, page: 1 } });
  }
  const pages = Math.max(1, Math.ceil(data.total / 20));
  return (
    <div>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl">All Qualifications</h1>
        <Button asChild>
          <Link to="/admin/qualifications/new">
            <Plus />
            New Qualification
          </Link>
        </Button>
      </div>
      <QualificationsSyncPanel />
      <div className="mb-6 grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            filter({ search });
          }}
        >
          <Label htmlFor="qual-search">Search</Label>
          <div className="relative mt-2">
            <Input
              id="qual-search"
              placeholder="Name, email or phone"
              maxLength={100}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pr-12"
            />
            <Button
              type="submit"
              size="icon"
              variant="ghost"
              className="absolute right-0 top-0"
              aria-label="Search qualifications"
              title="Search qualifications"
            >
              <Search />
            </Button>
          </div>
        </form>
        <div>
          <Label htmlFor="qual-type">Type</Label>
          <Select
            value={filters.type}
            onValueChange={(v) => filter({ type: v as QualificationFilters["type"] })}
          >
            <SelectTrigger id="qual-type" className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(["all", "voucher", "standard", "walkin"] as const).map((v) => (
                <SelectItem key={v} value={v}>
                  {v === "walkin" ? "Walk-in" : v.charAt(0).toUpperCase() + v.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {(["dateFrom", "dateTo"] as const).map((key) => (
          <div key={key}>
            <Label htmlFor={`qual-${key}`}>{key === "dateFrom" ? "From" : "To"}</Label>
            <Input
              id={`qual-${key}`}
              type="date"
              value={filters[key]}
              className="mt-2"
              onChange={(e) => filter({ [key]: e.target.value })}
            />
          </div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted">
            <tr>
              {[
                ...(data.allCompanies ? ["Company"] : []),
                "Applicant",
                "Email",
                "Type",
                "Last edited by",
                "Last update",
                "Actions",
              ].map((h) => (
                <th key={h} className="whitespace-nowrap p-4 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => {
              const q = qualificationRecord(row);
              return (
                <tr key={q.id} className="border-b border-border last:border-0">
                  {data.allCompanies && (
                    <td className="p-4">
                      <CompanyCell name={q.user_id ? data.companyNames[q.user_id] : null} />
                    </td>
                  )}
                  <td className="min-w-40 p-4">
                    <span className="block font-medium">
                      {q.applicant?.name || qualificationFullName(q.data) || "Walk-in"}
                    </span>
                    {!q.user_id && (
                      <Badge variant="outline" className="mt-1">
                        Walk-in
                      </Badge>
                    )}
                  </td>
                  <td className="max-w-64 break-all p-4">
                    {q.applicant?.email || String(q.data["email"] ?? "—")}
                  </td>
                  <td className="p-4">
                    <QualificationType data={q.data} />
                  </td>
                  <td className="p-4">{q.editor?.name || "—"}</td>
                  <td className="whitespace-nowrap p-4" title={qualificationDate(q.updated_at)}>
                    {qualificationDate(q.updated_at, true)}
                  </td>
                  <td className="p-4">
                    <div className="flex gap-1">
                      <Button asChild size="icon" variant="ghost">
                        <Link
                          to="/admin/qualifications/$id"
                          params={{ id: q.id }}
                          aria-label="View qualification"
                          title="View"
                        >
                          <Eye />
                        </Link>
                      </Button>
                      <Button asChild size="icon" variant="ghost">
                        <Link
                          to="/admin/qualifications/$id/edit"
                          params={{ id: q.id }}
                          aria-label="Edit qualification"
                          title="Edit"
                        >
                          <Pencil />
                        </Link>
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!data.rows.length && (
              <tr>
                <td
                  colSpan={data.allCompanies ? 7 : 6}
                  className="p-12 text-center text-muted-foreground"
                >
                  No qualifications found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 text-sm">
        <span>
          {data.total} qualifications · Page {filters.page} of {pages}
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous page"
            title="Previous page"
            disabled={filters.page <= 1}
            onClick={() =>
              void navigate({
                to: "/admin/qualifications",
                search: { ...filters, page: filters.page - 1 },
              })
            }
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next page"
            title="Next page"
            disabled={filters.page >= pages}
            onClick={() =>
              void navigate({
                to: "/admin/qualifications",
                search: { ...filters, page: filters.page + 1 },
              })
            }
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
    </div>
  );
}
const empty: QualData = {};
export function AdminQualificationNew() {
  return <AdminQualificationForm />;
}
export function AdminQualificationEdit({ id }: { id: string }) {
  const { data } = useSuspenseQuery(qualificationQuery(id));
  return <AdminQualificationForm qualification={qualificationRecord(data)} />;
}
function AdminQualificationForm({
  qualification: q,
}: {
  qualification?: ReturnType<typeof qualificationRecord>;
}) {
  const { data: clients } = useSuspenseQuery(clientUsersQuery);
  const { user } = useAuth();
  const [userId, setUserId] = useState<string | null>(q?.user_id ?? null);
  const [otherId, setOtherId] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const check = useServerFn(checkUserQualification);
  const create = useServerFn(createQualification);
  const update = useServerFn(updateQualification);
  const qc = useQueryClient();
  const navigate = useNavigate();
  async function assign(value: string) {
    const v = ++generation.current;
    const id = value === "walkin" ? null : value;
    setUserId(id);
    setOtherId(null);
    setConfirmed(false);
    setError("");
    if (!id) {
      setChecking(false);
      return;
    }
    setChecking(true);
    try {
      const existing = await check({ data: { userId: id } });
      if (v !== generation.current) return;
      if (existing && existing !== q?.id) setOtherId(existing);
    } catch (e) {
      if (v === generation.current)
        setError(e instanceof Error ? e.message : "Couldn't check qualification.");
    } finally {
      if (v === generation.current) setChecking(false);
    }
  }
  if (!user) return null;
  return (
    <div className="mx-auto max-w-2xl">
      <Button asChild variant="link" className="mb-6 p-0">
        <Link to="/admin/qualifications" search={defaultQualificationFilters}>
          <ArrowLeft />
          All Qualifications
        </Link>
      </Button>
      <h1 className="mb-8 text-3xl">{q ? "Edit Qualification" : "New Qualification"}</h1>
      <div className="mb-8 rounded-lg border border-border p-5">
        <Label htmlFor="qual-assignment" className="mb-3 block">
          Assign to user (optional)
        </Label>
        <Select
          value={userId ?? "walkin"}
          onValueChange={(v) => void assign(v)}
          disabled={checking}
        >
          <SelectTrigger
            id="qual-assignment"
            className="h-auto min-h-12 whitespace-normal [&>span]:line-clamp-none [&>span]:text-left"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="walkin">— Walk-in / intake (no linked user) —</SelectItem>
            {q?.user_id && !clients.some((c) => c.id === q.user_id) && (
              <SelectItem value={q.user_id}>
                {q.applicant?.name || q.applicant?.email || "Linked user"}
              </SelectItem>
            )}
            {clients.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name || c.email} ({c.email})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {checking && (
          <p className="mt-3 text-sm text-muted-foreground" role="status">
            Checking qualification…
          </p>
        )}
        {error && (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>
      {q && otherId && (
        <div className="mb-8 rounded-lg border border-warning-border bg-warning p-5 text-warning-foreground">
          <p>This user already has a qualification. Submitting will overwrite it.</p>
          <Label htmlFor="qual-overwrite" className="mt-4 flex items-start gap-3 leading-5">
            <Checkbox
              id="qual-overwrite"
              checked={confirmed}
              onCheckedChange={(v) => setConfirmed(v === true)}
            />
            Yes, overwrite the existing qualification.
          </Label>
        </div>
      )}
      <QualificationWizard
        userId={user.id}
        {...(q ? { qualificationId: q.id } : {})}
        initialData={q?.data ?? empty}
        submitDisabled={checking || Boolean(error) || Boolean(otherId && (!q || !confirmed))}
        onSubmit={async (data) => {
          if (checking || error || (otherId && !confirmed))
            throw new Error("Confirm overwrite before submitting.");
          const id = q
            ? await update({ data: { id: q.id, userId, data, confirmOverwrite: confirmed } })
            : await create({ data: { userId, data } });
          await qc.invalidateQueries({ queryKey: ["qualifications"] });
          await navigate({ to: "/admin/qualifications/$id", params: { id } });
        }}
      />
      <Dialog
        open={Boolean(!q && otherId)}
        onOpenChange={(open) => {
          if (!open) {
            setOtherId(null);
            setUserId(null);
          }
        }}
      >
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>User already has a registration</DialogTitle>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setOtherId(null);
                setUserId(null);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (otherId)
                  void navigate({ to: "/admin/qualifications/$id/edit", params: { id: otherId } });
              }}
            >
              Edit existing
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
