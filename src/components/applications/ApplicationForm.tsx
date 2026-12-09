import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  APPLICATION_PAGES,
  activeAppPath,
  cleanApplicationData,
  isAppFieldVisible,
  validateAppPage,
  type AppData,
  type AppPageKey,
} from "@/lib/forms/application-schema";
import { applicationDataInput, applicationErrors, localToday } from "@/lib/application-validation";
import { ApplicationField } from "./ApplicationField";
import { ApplicationDocuments } from "./ApplicationDocuments";

const emptyData: AppData = {};
// "documents" es el último paso del formulario (archivos del cliente).
type Step = AppPageKey | "documents";

// Campos con autoToday (fecha de firma): se llenan con hoy si están vacíos
function withAutoToday(d: AppData): AppData {
  const out = { ...d };
  for (const page of Object.values(APPLICATION_PAGES))
    for (const [key, f] of Object.entries(page.fields))
      if (f.autoToday && !out[key]) out[key] = localToday();
  return out;
}

export function ApplicationForm({
  userId,
  applicationId = "new",
  initialData = emptyData,
  staff = false,
  onSubmit,
  submitDisabled = false,
  documentsUserId = "",
}: {
  userId: string;
  applicationId?: string;
  initialData?: AppData;
  staff?: boolean;
  onSubmit: (data: AppData) => Promise<void>;
  submitDisabled?: boolean;
  /** Dueño de los documentos (el cliente). Vacío = no se muestra la sección. */
  documentsUserId?: string;
}) {
  const [data, setData] = useState<AppData>(() => withAutoToday(initialData));
  const [pageKey, setPageKey] = useState<Step>("rental_application");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState("");
  const sent = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const draftKey = `app_draft_${userId}_${applicationId}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const draft = applicationDataInput.safeParse(JSON.parse(raw));
        if (draft.success) setData(withAutoToday({ ...draft.data, ...initialData }));
      }
    } catch {
      /* Un borrador dañado o el almacenamiento deshabilitado no deben bloquear el formulario. */
    }
    setReady(true);
  }, [draftKey, initialData]);

  useEffect(() => {
    if (!ready || sent.current) return;
    try {
      localStorage.setItem(draftKey, JSON.stringify(data));
    } catch {
      /* El almacenamiento puede estar deshabilitado. */
    }
  }, [data, draftKey, ready]);

  const today = localToday();
  const path = activeAppPath(data, today);
  const steps: Step[] = documentsUserId ? [...path, "documents"] : path;
  const index = Math.max(0, steps.indexOf(pageKey));
  const onDocuments = steps[index] === "documents";
  const current: AppPageKey = onDocuments
    ? (path[path.length - 1] ?? "rental_application")
    : ((steps[index] as AppPageKey | undefined) ?? "rental_application");
  const page = APPLICATION_PAGES[current];

  function focusTop() {
    requestAnimationFrame(() => {
      heading.current?.focus();
      heading.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }

  function focusFirstError() {
    requestAnimationFrame(() => {
      document
        .querySelector('[aria-invalid="true"], [role="alert"]')
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }

  function move(key: Step) {
    setPageKey(key);
    setErrors({});
    setFailure("");
    focusTop();
  }

  function update(key: string, value: unknown) {
    setData((d) => ({ ...d, [key]: value }));
    setErrors((e) => {
      const next = { ...e };
      delete next[key];
      return next;
    });
    setFailure("");
  }

  function pageErrors(p: AppPageKey) {
    const errs = validateAppPage(p, data, today);
    const extra = applicationErrors(data, today);
    for (const key of Object.keys(APPLICATION_PAGES[p].fields))
      if (extra[key]) errs[key] = extra[key];
    return errs;
  }

  function next() {
    const errs = onDocuments ? {} : pageErrors(current);
    if (Object.keys(errs).length) {
      setErrors(errs);
      toast.warning("Please complete this section", {
        description: "Some required fields need your attention before continuing.",
      });
      focusFirstError();
      return;
    }
    const following = steps[index + 1];
    if (following) move(following);
  }

  async function submit() {
    const all: Record<string, string> = {};
    for (const p of path) Object.assign(all, pageErrors(p));
    if (Object.keys(all).length) {
      const first = path.find((p) => Object.keys(APPLICATION_PAGES[p].fields).some((k) => all[k]));
      if (first) setPageKey(first);
      setErrors(all);
      setFailure(all["form"] ?? "");
      toast.warning("Please check the form", {
        description: "Some required fields are missing or invalid.",
      });
      focusFirstError();
      return;
    }
    if (submitDisabled) return;
    setSaving(true);
    setFailure("");
    try {
      await onSubmit(cleanApplicationData(data, today));
      sent.current = true;
      try {
        localStorage.removeItem(draftKey);
      } catch {
        /* El envío ya fue exitoso. */
      }
    } catch (e) {
      setFailure(
        e instanceof Error ? e.message : "Couldn't save your application. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  const last = index === steps.length - 1;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (last) void submit();
        else next();
      }}
      className="min-w-0"
      aria-label="Rental application"
    >
      {index === 0 && (
        <div className="mb-6 rounded-lg border border-border bg-muted/40 p-6 text-center">
          <h2 className="text-xl">Rental Application</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Complete each section below. You can navigate back and forth; your progress is saved
            automatically.
          </p>
        </div>
      )}
      {onDocuments && documentsUserId ? (
        <div className="space-y-3">
          <p className="text-sm leading-6 text-muted-foreground">
            Last step: upload your documents. Each file is saved as soon as it finishes uploading,
            and you can also manage them later from <strong>My Profile</strong>.
          </p>
          <ApplicationDocuments userId={documentsUserId} />
        </div>
      ) : (
        <section className="overflow-hidden rounded-lg border border-border bg-card">
          <header className="flex items-center gap-3 border-b border-border p-5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
              {page.number}
            </span>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-brand-blue">
              <i className={`bi ${page.icon}`} aria-hidden="true" />
            </span>
            <h2 ref={heading} tabIndex={-1} className="text-lg font-bold outline-none">
              {page.title}
            </h2>
          </header>
          <div className="p-5 sm:p-6">
            {page.description && (
              <p className="mb-5 border-b border-dashed border-border pb-4 text-sm leading-6 text-muted-foreground">
                {page.description}
              </p>
            )}
            <fieldset
              disabled={saving || !ready}
              className="grid min-w-0 gap-x-5 gap-y-6 sm:grid-cols-2"
            >
              {Object.entries(page.fields)
                .filter(([, f]) => isAppFieldVisible(f, data))
                .map(([key, field]) => (
                  <ApplicationField
                    key={key}
                    fieldKey={key}
                    field={field}
                    data={data}
                    staff={staff}
                    error={errors[key]}
                    onChange={(v) => update(key, v)}
                  />
                ))}
            </fieldset>
          </div>
        </section>
      )}
      {failure && (
        <p role="alert" className="mt-5 text-sm text-destructive">
          {failure}
        </p>
      )}
      <div className="sticky bottom-0 mt-6 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-background p-4 shadow-sm">
        <span className="min-w-32 flex-1 text-sm text-muted-foreground">
          Section <strong className="text-foreground">{index + 1}</strong> of{" "}
          <strong className="text-foreground">{steps.length}</strong>
        </span>
        {index > 0 && (
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => {
              const p = steps[index - 1];
              if (p) move(p);
            }}
          >
            <ArrowLeft />
            Previous
          </Button>
        )}
        {last ? (
          <Button
            type="submit"
            disabled={saving || submitDisabled || !ready}
            className="bg-success text-white hover:bg-success/90"
          >
            <Send />
            {saving ? "Submitting…" : "Submit Application"}
          </Button>
        ) : (
          <Button type="submit" disabled={saving || !ready}>
            Continue
            <ArrowRight />
          </Button>
        )}
      </div>
    </form>
  );
}
