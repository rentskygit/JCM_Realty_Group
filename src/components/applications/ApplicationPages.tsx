import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FileText, ArrowLeft, Pencil, Eye, Plus } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { QualificationShell } from "@/components/qualifications/QualificationPages";
import { qualificationDate } from "@/components/qualifications/QualificationDetails";
import { myApplicationQuery, applicationQuery } from "@/lib/applications-query";
import { saveMyApplication } from "@/lib/applications.functions";
import {
  applicationRecord,
  defaultApplicationFilters,
  type ApplicationRecord,
} from "@/lib/application-validation";
import type { AppData } from "@/lib/forms/application-schema";
import { ApplicationForm } from "./ApplicationForm";
import { ApplicationDocuments } from "./ApplicationDocuments";
import {
  ApplicationDetails,
  ApplicationMeta,
  ApplicantTypeBadge,
  ApplicationPrint,
  applicationPrintName,
} from "./ApplicationDetails";
import { DownloadPdfButton, pdfFileName } from "@/components/print/PrintableDocument";

export function MyApplications() {
  const { data: a } = useSuspenseQuery(myApplicationQuery);
  const { user } = useAuth();
  return (
    <QualificationShell>
      <h1 className="mb-8 text-3xl">My Application</h1>
      {!a ? (
        <div className="border-y border-border py-12">
          <FileText className="mb-5 size-10 text-copper" />
          <h2 className="text-xl">You haven't filled out your application yet</h2>
          <p className="mb-6 mt-3 text-muted-foreground">
            Complete the rental application form once to be considered.
          </p>
          <Button asChild>
            <Link to="/applications/new">
              <Plus />
              Start Application
            </Link>
          </Button>
        </div>
      ) : (
        <div className="max-w-xl rounded-lg border border-border p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl">Rental Application</h2>
            <ApplicantTypeBadge data={applicationRecord(a).data} />
          </div>
          <dl className="my-6 space-y-3 text-sm">
            <div>
              <dt className="text-muted-foreground">Last edited</dt>
              <dd>
                {qualificationDate(a.updated_at)} · {qualificationDate(a.updated_at, true)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Last editor</dt>
              <dd>{a.last_edited_by === user?.id ? "You" : a.editor?.name || "—"}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link to="/applications/$id" params={{ id: a.id }}>
                <Eye />
                View details
              </Link>
            </Button>
            <Button asChild>
              <Link to="/applications/$id/edit" params={{ id: a.id }}>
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

const empty: AppData = {};

export function MyApplicationForm({ edit = false }: { edit?: boolean }) {
  const { data: a } = useSuspenseQuery(myApplicationQuery);
  const { user } = useAuth();
  const save = useServerFn(saveMyApplication);
  const qc = useQueryClient();
  const navigate = useNavigate();
  if (!user) return null;
  const initial = edit && a ? applicationRecord(a).data : empty;
  return (
    <QualificationShell>
      <div className="mx-auto max-w-3xl">
        <Button asChild variant="link" className="mb-6 p-0">
          <Link to="/applications">
            <ArrowLeft />
            My Application
          </Link>
        </Button>
        <h1 className="mb-8 text-3xl">{edit ? "Edit Application" : "New Application"}</h1>
        <ApplicationForm
          userId={user.id}
          documentsUserId={user.id}
          {...(edit && a ? { applicationId: a.id } : {})}
          initialData={initial}
          onSubmit={async (data) => {
            const id = await save({ data: { data } });
            await qc.invalidateQueries({ queryKey: ["applications"] });
            await navigate({ to: "/applications/$id", params: { id } });
          }}
        />
      </div>
    </QualificationShell>
  );
}

export function ApplicationDetailPage({ id, staff = false }: { id: string; staff?: boolean }) {
  return staff ? <StaffDetail id={id} /> : <MyDetail id={id} />;
}

function StaffDetail({ id }: { id: string }) {
  const { data } = useSuspenseQuery(applicationQuery(id));
  return <DetailContent id={id} staff a={applicationRecord(data)} />;
}

function MyDetail({ id }: { id: string }) {
  const { data } = useSuspenseQuery(myApplicationQuery);
  return data ? <DetailContent id={id} staff={false} a={applicationRecord(data)} /> : null;
}

function DetailContent({ id, staff, a }: { id: string; staff: boolean; a: ApplicationRecord }) {
  const { user } = useAuth();
  const content = (
    <>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl">Rental Application</h1>
        <div className="flex flex-wrap gap-3">
          <DownloadPdfButton fileName={pdfFileName("application", applicationPrintName(a))} />
          {staff ? (
            <Button asChild variant="outline">
              <Link to="/admin/applications" search={defaultApplicationFilters}>
                <ArrowLeft />
                Back
              </Link>
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link to="/applications">
                <ArrowLeft />
                Back
              </Link>
            </Button>
          )}
          <Button asChild>
            {staff ? (
              <Link to="/admin/applications/$id/edit" params={{ id }}>
                <Pencil />
                Edit
              </Link>
            ) : (
              <Link to="/applications/$id/edit" params={{ id }}>
                <Pencil />
                Edit
              </Link>
            )}
          </Button>
        </div>
      </div>
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="order-2 min-w-0 lg:order-1">
          <ApplicationDetails data={a.data} />
          {a.user_id && (
            <div className="mt-8">
              <ApplicationDocuments userId={a.user_id} readOnly />
            </div>
          )}
        </div>
        <div className="order-1 lg:order-2">
          <ApplicationMeta application={a} {...(user ? { currentUserId: user.id } : {})} />
        </div>
      </div>
      <ApplicationPrint application={a} />
    </>
  );
  // El staff ya está dentro del AdminLayout; el cliente usa el encabezado público.
  return staff ? <div>{content}</div> : <QualificationShell>{content}</QualificationShell>;
}
