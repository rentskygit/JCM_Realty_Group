import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  activePath,
  QUALIFICATION_PAGES,
  isFieldVisible,
  validatePage,
  validateAll,
  cleanQualificationData,
  type QualData,
  type PageKey,
} from "@/lib/forms/qualification-schema";
import {
  localToday,
  qualificationDataInput,
  qualificationErrors,
} from "@/lib/qualification-validation";
import { QualificationField } from "./QualificationField";
const emptyData: QualData = {};
export function QualificationWizard({
  userId,
  qualificationId = "new",
  initialData = emptyData,
  onSubmit,
  submitDisabled = false,
  initialPage = "contact",
  onProgress,
}: {
  userId: string;
  qualificationId?: string;
  initialData?: QualData;
  onSubmit: (data: QualData) => Promise<void>;
  submitDisabled?: boolean;
  // Página donde se retoma un progreso guardado
  initialPage?: PageKey;
  // Se llama (con pausa) cuando el usuario cambia algo, para guardar su progreso
  onProgress?: (data: QualData, page: PageKey) => void;
}) {
  const [data, setData] = useState<QualData>(initialData);
  const [pageKey, setPageKey] = useState<PageKey>(initialPage);
  const touched = useRef(false);
  const submitting = useRef(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState("");
  const sent = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const draftKey = `qual_draft_${userId}_${qualificationId}`;
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const draft = qualificationDataInput.safeParse(JSON.parse(raw));
        if (draft.success) setData({ ...draft.data, ...initialData });
      }
    } catch {
      /* Corrupt or unavailable drafts must not block the form. */
    }
    setReady(true);
  }, [draftKey, initialData]);
  useEffect(() => {
    if (!ready || sent.current) return;
    try {
      localStorage.setItem(draftKey, JSON.stringify(data));
    } catch {
      /* Storage can be disabled. */
    }
  }, [data, draftKey, ready]);
  // Guarda el progreso 1,5 s después del último cambio (solo si el usuario tocó algo)
  const progress = useRef(onProgress);
  progress.current = onProgress;
  const tracking = Boolean(onProgress);
  useEffect(() => {
    if (!tracking || !ready || sent.current || !touched.current) return;
    const timer = setTimeout(() => {
      if (!sent.current && !submitting.current) progress.current?.(data, pageKey);
    }, 1500);
    return () => clearTimeout(timer);
  }, [data, pageKey, ready, tracking]);
  const path = activePath(data);
  const index = Math.max(0, path.indexOf(pageKey));
  const current = path[index] ?? "contact";
  const page = QUALIFICATION_PAGES[current];
  function move(key: PageKey) {
    touched.current = true;
    setPageKey(key);
    setErrors({});
    setFailure("");
    requestAnimationFrame(() => {
      heading.current?.focus();
      heading.current?.scrollIntoView({ block: "start", behavior: "instant" });
    });
  }
  function update(key: string, value: unknown) {
    touched.current = true;
    setData((d) => ({ ...d, [key]: value }));
    setErrors((e) => {
      const next = { ...e };
      delete next[key];
      return next;
    });
    setFailure("");
  }
  async function submit() {
    const all = { ...validateAll(data, localToday()), ...qualificationErrors(data, localToday()) };
    if (Object.keys(all).length) {
      const first = path.find((p) =>
        Object.keys(QUALIFICATION_PAGES[p].fields).some((k) => all[k]),
      );
      if (first) setPageKey(first);
      setErrors(all);
      setFailure(all["form"] ?? "");
      requestAnimationFrame(() => heading.current?.focus());
      return;
    }
    if (submitDisabled) return;
    submitting.current = true;
    setSaving(true);
    setFailure("");
    try {
      await onSubmit(cleanQualificationData(data));
      sent.current = true;
      try {
        localStorage.removeItem(draftKey);
      } catch {
        /* Submission already succeeded. */
      }
    } catch (e) {
      setFailure(
        e instanceof Error ? e.message : "Couldn't save your qualification. Please try again.",
      );
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }
  function next() {
    const errs = validatePage(current, data, localToday());
    const additional = qualificationErrors(data, localToday());
    for (const key of Object.keys(page.fields)) if (additional[key]) errs[key] = additional[key];
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    const following = path[index + 1];
    if (following) move(following);
  }
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (index === path.length - 1) void submit();
        else next();
      }}
      className="min-w-0"
      aria-label="Rental qualification"
    >
      <nav aria-label="Qualification steps" className="mb-10 flex flex-wrap gap-2">
        {path.map((p, i) => (
          <Button
            key={p}
            type="button"
            size="sm"
            variant={i === index ? "default" : "outline"}
            disabled={saving || i > index}
            aria-current={i === index ? "step" : undefined}
            onClick={() => {
              if (i < index) move(p);
            }}
            className="h-auto min-h-10 gap-2 rounded-full px-4"
          >
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-current text-xs">
              {i < index ? <Check className="size-3" /> : i + 1}
            </span>
            {p === "contact"
              ? "Contact"
              : p === "background"
                ? "Background"
                : p.charAt(0).toUpperCase() + p.slice(1)}
          </Button>
        ))}
      </nav>
      <div className="mb-8">
        <p className="mb-2 text-sm text-muted-foreground">
          Step {index + 1} of {path.length}
        </p>
        <h2 ref={heading} tabIndex={-1} className="text-2xl outline-none">
          {page.title}
        </h2>
        {page.description && (
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{page.description}</p>
        )}
        {page.subtitle && <h3 className="mt-4 text-lg">{page.subtitle}</h3>}
      </div>
      <fieldset disabled={saving || !ready} className="grid min-w-0 gap-6">
        {Object.entries(page.fields)
          .filter(([, f]) => isFieldVisible(f, data))
          .map(([key, field]) => (
            <QualificationField
              key={key}
              fieldKey={key}
              field={field}
              data={data}
              error={errors[key]}
              onChange={(v) => update(key, v)}
            />
          ))}
      </fieldset>
      {failure && (
        <p role="alert" className="mt-5 text-sm text-destructive">
          {failure}
        </p>
      )}
      <div className="mt-8 flex justify-between gap-3 border-t border-border pt-6">
        <Button
          type="button"
          variant="outline"
          disabled={index === 0 || saving}
          onClick={() => {
            const p = path[index - 1];
            if (p) move(p);
          }}
        >
          <ArrowLeft />
          Previous
        </Button>
        {index === path.length - 1 ? (
          <Button type="submit" disabled={saving || submitDisabled || !ready}>
            <Send />
            {saving ? "Submitting…" : "Submit"}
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
