import { format, formatDistanceToNow } from "date-fns";
import { Badge } from "@/components/ui/badge";
import {
  activePath,
  QUALIFICATION_PAGES,
  isFieldVisible,
  hasVoucher,
  qualificationFullName,
  type FieldDef,
  type QualData,
} from "@/lib/forms/qualification-schema";
import type { QualificationRecord } from "@/lib/qualification-validation";
import { formatPhone } from "@/lib/phone";
import { PrintableDocument, type PrintSection } from "@/components/print/PrintableDocument";
export function qualificationDate(value: string | null, relative = false) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return relative
    ? formatDistanceToNow(date, { addSuffix: true })
    : format(date, "MM/dd/yyyy, h:mm a");
}
function display(value: unknown, field: FieldDef) {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.join(", ");
  if (field.type === "phone" && typeof value === "string") return formatPhone(value, "");
  if (field.type === "date" && typeof value === "string") {
    const [y, m, d] = value.split("-");
    return `${m}/${d}/${y}`;
  }
  if (field.type === "number" && field.prefix)
    return `$${Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return String(value);
}
// Valor de una respuesta listo para mostrar (listas, fechas, teléfono, dinero)
export const qualificationValue = display;
export function QualificationType({ data }: { data: QualData }) {
  return (
    <Badge
      className={
        hasVoucher(data)
          ? "border-brand-blue/20 bg-brand-blue/10 text-brand-blue"
          : "border-border bg-muted text-muted-foreground"
      }
      variant="outline"
    >
      {hasVoucher(data) ? "Voucher" : "Standard"}
    </Badge>
  );
}
export function QualificationDetails({ data }: { data: QualData }) {
  return (
    <div className="divide-y divide-border">
      {activePath(data).map((p) => {
        const page = QUALIFICATION_PAGES[p];
        const fields = Object.entries(page.fields).filter(
          ([key, f]) =>
            isFieldVisible(f, data) &&
            data[key] != null &&
            data[key] !== "" &&
            (!Array.isArray(data[key]) || (data[key] as unknown[]).length > 0),
        );
        if (!fields.length) return null;
        return (
          <section key={p} className="py-8 first:pt-0">
            <h2 className="mb-5 text-xl">{page.title}</h2>
            <dl className="grid gap-5">
              {fields.map(([key, f]) => (
                <div key={key}>
                  <dt className="text-sm text-muted-foreground">{f.label}</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words leading-6">
                    {display(data[key], f)}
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
export function QualificationMeta({
  qualification: q,
  currentUserId,
}: {
  qualification: QualificationRecord;
  currentUserId?: string;
}) {
  const name = q.applicant?.name || qualificationFullName(q.data) || "Walk-in";
  const email = q.applicant?.email || String(q.data["email"] ?? "—");
  return (
    <aside className="rounded-lg border border-border bg-card p-6">
      <div className="mb-6 flex flex-wrap gap-2">
        <QualificationType data={q.data} />
        {!q.user_id && <Badge variant="outline">Walk-in</Badge>}
      </div>
      <dl className="grid gap-5">
        <div>
          <dt className="text-sm text-muted-foreground">Applicant</dt>
          <dd className="mt-1 break-words font-medium">{name}</dd>
          <dd className="break-all text-sm text-muted-foreground">{email}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Last edited</dt>
          <dd className="mt-1 text-sm">{qualificationDate(q.updated_at)}</dd>
          <dd className="text-sm text-muted-foreground">{qualificationDate(q.updated_at, true)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Last editor</dt>
          <dd className="mt-1">
            {currentUserId && q.last_edited_by === currentUserId ? "You" : q.editor?.name || "—"}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Type</dt>
          <dd className="mt-1">{hasVoucher(q.data) ? "Voucher" : "Standard"}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Submitted</dt>
          <dd className="mt-1 text-sm">{qualificationDate(q.submitted_at)}</dd>
        </div>
      </dl>
    </aside>
  );
}

function qualificationPrintSections(data: QualData): PrintSection[] {
  return activePath(data).map((p) => {
    const page = QUALIFICATION_PAGES[p];
    return {
      title: page.title,
      fields: Object.entries(page.fields)
        .filter(
          ([key, f]) =>
            isFieldVisible(f, data) &&
            data[key] != null &&
            data[key] !== "" &&
            data[key] !== false &&
            (!Array.isArray(data[key]) || (data[key] as unknown[]).length > 0),
        )
        .map(([key, f]) => {
          const value = display(data[key], f);
          return { label: f.label, value, long: f.type === "textarea" || value.length > 60 };
        }),
    };
  });
}

export function qualificationPrintName(q: QualificationRecord) {
  return q.applicant?.name || qualificationFullName(q.data) || "Walk-in";
}

export function QualificationPrint({ qualification: q }: { qualification: QualificationRecord }) {
  return (
    <PrintableDocument
      docType="Rental Qualification"
      title={qualificationPrintName(q)}
      subtitle={`Submitted ${qualificationDate(q.submitted_at ?? q.created_at)}`}
      meta={[
        { label: "Email", value: q.applicant?.email || String(q.data["email"] ?? "—") },
        { label: "Type", value: hasVoucher(q.data) ? "Voucher" : "Standard" },
        { label: "Last edited", value: qualificationDate(q.updated_at) },
        { label: "Last editor", value: q.editor?.name || "—" },
      ]}
      sections={qualificationPrintSections(q.data)}
    />
  );
}
