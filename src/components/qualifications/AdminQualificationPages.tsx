import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Eye, Pencil, ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  getClientQualificationDraft,
  type QualificationDraft,
} from "@/lib/qualifications.functions";
import {
  qualificationFullName,
  upgradeQualificationData,
  type QualData,
} from "@/lib/forms/qualification-schema";
import {
  defaultQualificationFilters,
  type QualificationFilters,
} from "@/lib/qualification-validation";
import { QualificationWizard } from "./QualificationWizard";
import { QualificationType, qualificationDate, qualificationValue } from "./QualificationDetails";
import { draftProgress, qualificationRecord } from "./QualificationPages";
import { useAuth } from "@/hooks/useAuth";
import { CompanyCell } from "@/components/admin/CompanySwitcher";
import { QualificationsSyncPanel } from "./QualificationsSyncPanel";
import { QualificationColumnsMenu, QualificationFiltersBar } from "./QualificationFiltersBar";
import { DEFAULT_QUAL_COLUMNS, QUAL_COLUMNS, qualField } from "@/lib/qualification-list";
// Columnas visibles guardadas en este navegador
const COLUMNS_KEY = "jcm.qualifications.columns";
function savedColumns() {
  try {
    const raw = typeof window === "undefined" ? null : window.localStorage.getItem(COLUMNS_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : null;
    if (Array.isArray(list)) {
      const known = new Set(QUAL_COLUMNS.map((c) => c.key));
      const keys = list.filter((k): k is string => typeof k === "string" && known.has(k));
      if (keys.length) return keys;
    }
  } catch {
    // almacenamiento no disponible: se usan las columnas por defecto
  }
  return DEFAULT_QUAL_COLUMNS;
}

export function AllQualifications({ filters }: { filters: QualificationFilters }) {
  const { data } = useSuspenseQuery(qualificationsQuery(filters));
  const navigate = useNavigate();
  const [columns, setColumns] = useState<string[]>(savedColumns);
  function changeColumns(next: string[]) {
    setColumns(next);
    try {
      window.localStorage.setItem(COLUMNS_KEY, JSON.stringify(next));
    } catch {
      // sin almacenamiento: solo dura mientras la página esté abierta
    }
  }
  const pages = Math.max(1, Math.ceil(data.total / 20));
  const airtable = (data as { airtable?: Record<string, boolean> }).airtable ?? {};
  const visible = QUAL_COLUMNS.filter((c) => columns.includes(c.key));

  function cell(key: string, q: ReturnType<typeof qualificationRecord>): ReactNode {
    switch (key) {
      case "applicant":
        return (
          <td key={key} className="min-w-40 p-4">
            <span className="block font-medium">
              {q.applicant?.name || qualificationFullName(q.data) || "Walk-in"}
            </span>
            {!q.user_id && (
              <Badge variant="outline" className="mt-1">
                Walk-in
              </Badge>
            )}
          </td>
        );
      case "email":
        return (
          <td key={key} className="max-w-64 break-all p-4">
            {q.applicant?.email || String(q.data["email"] ?? "—")}
          </td>
        );
      case "type":
        return (
          <td key={key} className="p-4">
            <QualificationType data={q.data} />
          </td>
        );
      case "editor":
        return (
          <td key={key} className="p-4">
            {q.editor?.name || "—"}
          </td>
        );
      case "updated":
      case "submitted": {
        const date = key === "updated" ? q.updated_at : (q.submitted_at ?? q.created_at);
        return (
          <td key={key} className="whitespace-nowrap p-4" title={qualificationDate(date)}>
            {qualificationDate(date, true)}
          </td>
        );
      }
      case "airtable":
        return (
          <td key={key} className="whitespace-nowrap p-4">
            {airtable[q.id] ? (
              <Badge variant="outline" className="border-success/30 bg-success/10 text-success">
                Synced
              </Badge>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </td>
        );
      default: {
        const f = qualField(key.slice(6));
        const v = f ? q.data[f.key] : undefined;
        const empty = v == null || v === "" || (Array.isArray(v) && !v.length);
        const shown = f && !empty ? qualificationValue(v, f.field) : "—";
        return (
          <td key={key} className="max-w-64 p-4">
            <span className="line-clamp-2" title={shown}>
              {shown}
            </span>
          </td>
        );
      }
    }
  }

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
      <QualificationFiltersBar
        key={JSON.stringify({ ...filters, page: 0 })}
        filters={filters}
        onApply={(next) => void navigate({ to: "/admin/qualifications", search: next })}
      />
      <div className="mb-3 flex justify-end">
        <QualificationColumnsMenu visible={columns} onChange={changeColumns} />
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted">
            <tr>
              {data.allCompanies && <th className="whitespace-nowrap p-4 font-medium">Company</th>}
              {visible.map((c) => (
                <th key={c.key} className="whitespace-nowrap p-4 font-medium">
                  {c.label}
                </th>
              ))}
              <th className="whitespace-nowrap p-4 font-medium">Actions</th>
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
                  {visible.map((c) => cell(c.key, q))}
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
                  colSpan={visible.length + (data.allCompanies ? 2 : 1)}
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
  const loadDraft = useServerFn(getClientQualificationDraft);
  // Progreso que el cliente dejó sin terminar; se carga al elegirlo
  const [resume, setResume] = useState<QualificationDraft | null>(null);
  const [wizardKey, setWizardKey] = useState(0);
  function applyDraft(draft: QualificationDraft | null) {
    setResume(draft);
    setWizardKey((k) => k + 1);
  }
  async function findDraft(id: string, v: number) {
    try {
      const draft = await loadDraft({ data: { userId: id } });
      if (v !== generation.current) return;
      // Al editar, solo si el progreso es más reciente que la qualification guardada
      const newer = !q?.updated_at || (draft && draft.updated_at > q.updated_at);
      if (draft && newer) applyDraft(draft);
    } catch {
      /* Sin progreso guardado: se sigue con el formulario normal. */
    }
  }
  // Al abrir una qualification de un cliente, se revisa si dejó cambios sin terminar.
  useEffect(() => {
    if (q?.user_id) void findDraft(q.user_id, generation.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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
    if (resume) applyDraft(null);
    if (!id) {
      setChecking(false);
      return;
    }
    setChecking(true);
    try {
      const existing = await check({ data: { userId: id } });
      if (v !== generation.current) return;
      if (existing && existing !== q?.id) setOtherId(existing);
      else if (!existing || existing === q?.id) await findDraft(id, v);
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
      {resume && (
        <div
          className="mb-8 rounded-lg border border-brand-blue/20 bg-brand-blue/10 p-5 text-sm"
          role="status"
        >
          <p className="font-medium">Saved progress loaded</p>
          <p className="mt-1 text-muted-foreground">
            This client left the qualification unfinished ({draftProgress(resume)}, saved{" "}
            {qualificationDate(resume.updated_at, true)}). It continues from where they stopped.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={() => applyDraft(null)}
          >
            Start without the saved progress
          </Button>
        </div>
      )}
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
        key={wizardKey}
        userId={user.id}
        {...(q ? { qualificationId: q.id } : {})}
        initialData={
          resume ? upgradeQualificationData(resume.data as QualData) : (q?.data ?? empty)
        }
        {...(resume ? { initialPage: resume.page } : {})}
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
