import { useQuery, useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FileCheck2, ArrowLeft, Pencil, Eye, Plus } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { Button } from "@/components/ui/button";
import {
  myQualificationDraftQuery,
  myQualificationQuery,
  qualificationQuery,
} from "@/lib/qualifications-query";
import {
  saveMyQualification,
  saveMyQualificationDraft,
  type QualificationDraft,
} from "@/lib/qualifications.functions";
import { QualificationWizard } from "./QualificationWizard";
import {
  QualificationDetails,
  QualificationMeta,
  QualificationType,
  qualificationDate,
  QualificationPrint,
  qualificationPrintName,
} from "./QualificationDetails";
import { DownloadPdfButton, pdfFileName } from "@/components/print/PrintableDocument";
import {
  activePath,
  upgradeQualificationData,
  type PageKey,
  type QualData,
} from "@/lib/forms/qualification-schema";
import type { QualificationRecord } from "@/lib/qualification-validation";
import type { ReactNode } from "react";
export function qualificationRecord(
  q: Omit<QualificationRecord, "data"> & { data: unknown },
): QualificationRecord {
  return {
    ...q,
    data:
      q.data && typeof q.data === "object" && !Array.isArray(q.data)
        ? upgradeQualificationData(q.data as QualData)
        : {},
  };
}
// "Step 3 of 6" para un progreso guardado
export function draftProgress(draft: Pick<QualificationDraft, "data" | "page">) {
  const path = activePath(draft.data);
  const index = Math.max(0, path.indexOf(draft.page as PageKey));
  return `Step ${index + 1} of ${path.length}`;
}
export function QualificationShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-8">{children}</main>
      <SiteFooter />
    </div>
  );
}
export function MyQualifications() {
  const { data: q } = useSuspenseQuery(myQualificationQuery);
  const { data: draft } = useQuery(myQualificationDraftQuery);
  const { user } = useAuth();
  return (
    <QualificationShell>
      <h1 className="mb-8 text-3xl">My Qualifications</h1>
      {!q ? (
        <div className="border-y border-border py-12">
          <FileCheck2 className="mb-5 size-10 text-copper" />
          {draft ? (
            <>
              <h2 className="text-xl">Your qualification is in progress</h2>
              <p className="mb-6 mt-3 text-muted-foreground">
                {draftProgress(draft)} · saved {qualificationDate(draft.updated_at, true)}. Pick up
                where you left off.
              </p>
              <Button asChild>
                <Link to="/qualifications/new">
                  <Pencil />
                  Continue Qualification
                </Link>
              </Button>
            </>
          ) : (
            <>
              <h2 className="text-xl">You haven't filled out your qualification yet</h2>
              <p className="mb-6 mt-3 text-muted-foreground">
                Complete the form once to be considered for showings.
              </p>
              <Button asChild>
                <Link to="/qualifications/new">
                  <Plus />
                  Start Qualification
                </Link>
              </Button>
            </>
          )}
        </div>
      ) : (
        <div className="max-w-xl rounded-lg border border-border p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl">Rental Qualification</h2>
            <QualificationType data={qualificationRecord(q).data} />
          </div>
          <dl className="my-6 space-y-3 text-sm">
            <div>
              <dt className="text-muted-foreground">Last edited</dt>
              <dd>
                {qualificationDate(q.updated_at)} · {qualificationDate(q.updated_at, true)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Last editor</dt>
              <dd>{q.last_edited_by === user?.id ? "You" : q.editor?.name || "—"}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link to="/qualifications/$id" params={{ id: q.id }}>
                <Eye />
                View details
              </Link>
            </Button>
            <Button asChild>
              <Link to="/qualifications/$id/edit" params={{ id: q.id }}>
                <Pencil />
                Edit
              </Link>
            </Button>
          </div>
        </div>
      )}
    </QualificationShell>
  );
}
const empty: QualData = {};
export function MyQualificationForm({ edit = false }: { edit?: boolean }) {
  const { data: q } = useSuspenseQuery(myQualificationQuery);
  const { data: draft } = useSuspenseQuery(myQualificationDraftQuery);
  const { user } = useAuth();
  const save = useServerFn(saveMyQualification);
  const saveDraft = useServerFn(saveMyQualificationDraft);
  const qc = useQueryClient();
  const navigate = useNavigate();
  if (!user) return null;
  const saved = edit && q ? qualificationRecord(q).data : empty;
  // Retoma el progreso guardado si es más reciente que lo ya enviado
  const resume =
    draft && (!(edit && q) || !q?.updated_at || draft.updated_at > q.updated_at) ? draft : null;
  const initial = resume ? upgradeQualificationData(resume.data as QualData) : saved;
  return (
    <QualificationShell>
      <div className="mx-auto max-w-2xl">
        <Button asChild variant="link" className="mb-6 p-0">
          <Link to="/qualifications">
            <ArrowLeft />
            My Qualifications
          </Link>
        </Button>
        <h1 className="mb-8 text-3xl">{edit ? "Edit Qualification" : "Rental Qualification"}</h1>
        <QualificationWizard
          userId={user.id}
          {...(edit && q ? { qualificationId: q.id } : {})}
          initialData={initial}
          {...(resume ? { initialPage: resume.page } : {})}
          onProgress={(data, page) => {
            void saveDraft({ data: { data, page } }).catch(() => {
              /* Si no se puede guardar el progreso, el formulario sigue funcionando. */
            });
          }}
          onSubmit={async (data) => {
            const id = await save({ data: { data } });
            await qc.invalidateQueries({ queryKey: ["qualifications"] });
            await navigate({ to: "/qualifications/$id", params: { id } });
          }}
        />
      </div>
    </QualificationShell>
  );
}
export function QualificationDetailPage({ id, staff = false }: { id: string; staff?: boolean }) {
  return staff ? <StaffDetail id={id} /> : <MyDetail id={id} />;
}
function StaffDetail({ id }: { id: string }) {
  const { data } = useSuspenseQuery(qualificationQuery(id));
  return <DetailContent id={id} staff q={qualificationRecord(data)} />;
}
function MyDetail({ id }: { id: string }) {
  const { data } = useSuspenseQuery(myQualificationQuery);
  return data ? <DetailContent id={id} staff={false} q={qualificationRecord(data)} /> : null;
}
function DetailContent({ id, staff, q }: { id: string; staff: boolean; q: QualificationRecord }) {
  const { user } = useAuth();
  return (
    <QualificationShell>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl">Rental Qualification</h1>
        <div className="flex flex-wrap gap-3">
          <DownloadPdfButton fileName={pdfFileName("qualification", qualificationPrintName(q))} />
          <Button asChild variant="outline">
            <Link
              to={staff ? "/admin/qualifications" : "/qualifications"}
              {...(staff
                ? {
                    search: {
                      search: "",
                      type: "all" as const,
                      dateFrom: "",
                      dateTo: "",
                      page: 1,
                      fields: {},
                    },
                  }
                : {})}
            >
              <ArrowLeft />
              Back
            </Link>
          </Button>
          <Button asChild>
            <Link
              to={staff ? "/admin/qualifications/$id/edit" : "/qualifications/$id/edit"}
              params={{ id }}
            >
              <Pencil />
              Edit
            </Link>
          </Button>
        </div>
      </div>
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="order-2 min-w-0 lg:order-1">
          <QualificationDetails data={q.data} />
        </div>
        <div className="order-1 lg:order-2">
          <QualificationMeta qualification={q} {...(user ? { currentUserId: user.id } : {})} />
        </div>
      </div>
      <QualificationPrint qualification={q} />
    </QualificationShell>
  );
}
