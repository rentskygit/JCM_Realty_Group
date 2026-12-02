import { Badge } from "@/components/ui/badge";
import { qualificationDate } from "@/components/qualifications/QualificationDetails";
import {
  APPLICATION_PAGES,
  APPLICATION_PATH,
  applicationFullName,
  displayAppValue,
  isAppFieldVisible,
  type AppData,
} from "@/lib/forms/application-schema";
import type { ApplicationRecord } from "@/lib/application-validation";
import { PrintableDocument, type PrintSection } from "@/components/print/PrintableDocument";

export function ApplicantTypeBadge({ data }: { data: AppData }) {
  const type = data["applicant_type"];
  if (type === "tenant")
    return (
      <Badge variant="outline" className="border-brand-blue/20 bg-brand-blue/10 text-brand-blue">
        Tenant
      </Badge>
    );
  if (type === "guarantor")
    return (
      <Badge variant="outline" className="border-warning-border bg-warning text-warning-foreground">
        Guarantor
      </Badge>
    );
  return <span className="text-sm text-muted-foreground">—</span>;
}

export function ApplicationDetails({ data }: { data: AppData }) {
  return (
    <div className="divide-y divide-border">
      {APPLICATION_PATH.map((p) => {
        const page = APPLICATION_PAGES[p];
        const fields = Object.entries(page.fields).filter(
          ([key, f]) =>
            f.type !== "heading" &&
            isAppFieldVisible(f, data) &&
            data[key] != null &&
            data[key] !== "" &&
            data[key] !== false,
        );
        if (!fields.length) return null;
        return (
          <section key={p} className="py-8 first:pt-0">
            <h2 className="mb-5 text-xl">{page.title}</h2>
            <dl className="grid gap-5 sm:grid-cols-2">
              {fields.map(([key, f]) => (
                <div
                  key={key}
                  className={
                    f.type === "textarea" || f.type === "single_check" ? "sm:col-span-2" : ""
                  }
                >
                  <dt className="text-sm text-muted-foreground">{f.label}</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words leading-6">
                    {displayAppValue(f, data[key])}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
    </div>
  );
}

export function ApplicationMeta({
  application: a,
  currentUserId,
}: {
  application: ApplicationRecord;
  currentUserId?: string;
}) {
  return (
    <aside className="rounded-lg border border-border bg-card p-6">
      <div className="mb-6">
        <ApplicantTypeBadge data={a.data} />
      </div>
      <dl className="grid gap-5">
        <div>
          <dt className="text-sm text-muted-foreground">Applicant</dt>
          <dd className="mt-1 break-words font-medium">{a.applicant?.name || "—"}</dd>
          <dd className="break-all text-sm text-muted-foreground">{a.applicant?.email || "—"}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Last edited</dt>
          <dd className="mt-1 text-sm">{qualificationDate(a.updated_at)}</dd>
          <dd className="text-sm text-muted-foreground">{qualificationDate(a.updated_at, true)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Last editor</dt>
          <dd className="mt-1">
            {currentUserId && a.last_edited_by === currentUserId ? "You" : a.editor?.name || "—"}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Submitted</dt>
          <dd className="mt-1 text-sm">{qualificationDate(a.submitted_at)}</dd>
        </div>
      </dl>
    </aside>
  );
}

function applicationPrintSections(data: AppData): PrintSection[] {
  return APPLICATION_PATH.map((p) => {
    const page = APPLICATION_PAGES[p];
    return {
      title: page.title,
      fields: Object.entries(page.fields)
        .filter(
          ([key, f]) =>
            f.type !== "heading" &&
            isAppFieldVisible(f, data) &&
            data[key] != null &&
            data[key] !== "" &&
            data[key] !== false,
        )
        .map(([key, f]) => {
          const value = displayAppValue(f, data[key]);
          return {
            label: f.label ?? key,
            value,
            long: f.type === "textarea" || f.type === "single_check" || value.length > 60,
          };
        }),
    };
  });
}

export function applicationPrintName(a: ApplicationRecord) {
  return applicationFullName(a.data) || a.applicant?.name || "Applicant";
}

export function ApplicationPrint({ application: a }: { application: ApplicationRecord }) {
  const type = a.data["applicant_type"];
  return (
    <PrintableDocument
      docType="Rental Application"
      title={applicationPrintName(a)}
      subtitle={`Submitted ${qualificationDate(a.submitted_at ?? a.created_at)}`}
      meta={[
        { label: "Email", value: a.applicant?.email || "—" },
        {
          label: "Applying as",
          value: type === "tenant" ? "Tenant" : type === "guarantor" ? "Guarantor" : "—",
        },
        { label: "Last edited", value: qualificationDate(a.updated_at) },
        { label: "Last editor", value: a.editor?.name || "—" },
      ]}
      sections={applicationPrintSections(a.data)}
    />
  );
}
