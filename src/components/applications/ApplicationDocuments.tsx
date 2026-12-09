import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  CheckCircle2,
  Eye,
  FileText,
  GripVertical,
  Loader2,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import {
  DOCUMENTS_BUCKET,
  DOCUMENT_ACCEPT,
  DOCUMENT_RULES,
  documentProblem,
  formatBytes,
  type ApplicationDocument,
  type DocumentCategory,
} from "@/lib/application-documents";
import {
  confirmDocumentUpload,
  deleteApplicationDocument,
  listApplicationDocuments,
  reorderApplicationDocuments,
  requestDocumentUpload,
  swapSocialSecuritySides,
} from "@/lib/application-documents.functions";
import { cn } from "@/lib/utils";

const isImage = (d: ApplicationDocument) =>
  d.mime_type.startsWith("image/") && !/hei[cf]/.test(d.mime_type);

// Sección "Documents" de la Application. Los archivos quedan en el perfil del usuario
// (no en una application concreta) y solo los ven él y el staff autorizado.
export function ApplicationDocuments({
  userId,
  readOnly = false,
  title = "Documents",
}: {
  userId: string;
  readOnly?: boolean;
  title?: string;
}) {
  const qc = useQueryClient();
  const list = useServerFn(listApplicationDocuments);
  const requestUpload = useServerFn(requestDocumentUpload);
  const confirmUpload = useServerFn(confirmDocumentUpload);
  const reorder = useServerFn(reorderApplicationDocuments);
  const swap = useServerFn(swapSocialSecuritySides);
  const remove = useServerFn(deleteApplicationDocument);
  const key = ["application-documents", userId];
  const docs = useQuery({
    queryKey: key,
    queryFn: () => list({ data: { userId } }),
    enabled: Boolean(userId),
    // Los enlaces de vista caducan a los 10 minutos: se renuevan antes.
    refetchInterval: 8 * 60_000,
  });
  const [uploading, setUploading] = useState<Partial<Record<DocumentCategory, string[]>>>({});
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<ApplicationDocument | null>(null);

  const all = docs.data ?? [];
  const byCategory = (c: DocumentCategory) =>
    all.filter((d) => d.category === c).sort((a, b) => a.sort_order - b.sort_order);
  const setList = (next: ApplicationDocument[]) => qc.setQueryData(key, next);

  async function upload(category: DocumentCategory, files: File[]) {
    const rule = DOCUMENT_RULES[category];
    const room = rule.max === 1 ? 1 : rule.max - byCategory(category).length;
    if (room <= 0) {
      toast.warning(`You can upload up to ${rule.max} files here. Delete one to add another.`);
      return;
    }
    if (files.length > room) toast.info(`Only the first ${room} file(s) were added.`);
    for (const file of files.slice(0, room)) {
      const problem = documentProblem(file);
      if (problem) {
        toast.error(problem);
        continue;
      }
      setUploading((u) => ({ ...u, [category]: [...(u[category] ?? []), file.name] }));
      try {
        const ticket = await requestUpload({
          data: { userId, category, fileName: file.name, mimeType: file.type, size: file.size },
        });
        const sent = await supabase.storage
          .from(DOCUMENTS_BUCKET)
          .uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: ticket.mimeType });
        if (sent.error) throw new Error(`Couldn't upload "${file.name}". Please try again.`);
        setList(
          await confirmUpload({
            data: { userId, category, path: ticket.path, fileName: file.name },
          }),
        );
        toast.success(`"${file.name}" uploaded securely.`);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : `Couldn't upload "${file.name}".`);
      } finally {
        setUploading((u) => {
          const names = [...(u[category] ?? [])];
          names.splice(names.indexOf(file.name), 1);
          return { ...u, [category]: names };
        });
      }
    }
  }

  async function run(action: () => Promise<ApplicationDocument[]>, success?: string) {
    setBusy(true);
    try {
      setList(await action());
      if (success) toast.success(success);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      await qc.invalidateQueries({ queryKey: key });
    } finally {
      setBusy(false);
    }
  }

  function moveTo(category: DocumentCategory, from: number, to: number) {
    const items = byCategory(category);
    if (to < 0 || to >= items.length || from === to) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    if (!moved) return;
    next.splice(to, 0, moved);
    // Se ve el cambio al instante y luego se guarda.
    setList([
      ...all.filter((d) => d.category !== category),
      ...next.map((d, i) => ({ ...d, sort_order: i })),
    ]);
    void run(() => reorder({ data: { userId, category, ids: next.map((d) => d.id) } }));
  }

  const ssnFront = byCategory("ssn_front")[0];
  const ssnBack = byCategory("ssn_back")[0];
  const done = {
    ssn: Boolean(ssnFront && ssnBack),
    pay: byCategory("pay_stub").length > 0,
    credit: byCategory("credit_report").length > 0,
  };
  const completed = Object.values(done).filter(Boolean).length;

  if (!userId) return null;
  if (docs.error)
    return (
      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="mt-2 text-sm text-muted-foreground" role="alert">
          {docs.error instanceof Error ? docs.error.message : "Couldn't load documents."}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => void docs.refetch()}
        >
          Try again
        </Button>
      </section>
    );

  return (
    <section
      className="overflow-hidden rounded-lg border border-border bg-card"
      aria-labelledby="docs-title"
    >
      <header className="flex flex-wrap items-center gap-3 border-b border-border p-5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-brand-blue">
          <i className="bi bi-folder2-open" aria-hidden="true" />
        </span>
        <h2 id="docs-title" className="text-lg font-bold">
          {title}
        </h2>
        <span className="ml-auto text-sm text-muted-foreground">
          {completed} of 3 sections complete
        </span>
      </header>
      <div className="space-y-8 p-5 sm:p-6">
        <div
          role="note"
          className="flex gap-3 rounded-lg border border-success/30 bg-success/10 p-4 text-sm leading-6"
        >
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
          <p>
            <strong>Your files are stored securely.</strong> Every document you upload is kept
            private and encrypted in your profile. Only you and authorized JCM Realty Group staff
            can view it. Accepted: photos (JPG, PNG, HEIC) or PDF, up to 10 MB each. You can upload
            them in any order.
          </p>
        </div>

        {docs.isPending ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="size-4 animate-spin" /> Loading documents…
          </p>
        ) : (
          <>
            <Block
              n={1}
              title="Social Security card"
              hint="Upload a clear photo of the front and the back of your card."
              complete={done.ssn}
              action={
                !readOnly && (ssnFront || ssnBack) ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void run(() => swap({ data: { userId } }), "Front and back swapped.")
                    }
                  >
                    <ArrowLeftRight /> Swap front / back
                  </Button>
                ) : null
              }
            >
              <div className="grid gap-4 sm:grid-cols-2">
                {(["ssn_front", "ssn_back"] as const).map((c) => {
                  const doc = c === "ssn_front" ? ssnFront : ssnBack;
                  return (
                    <div key={c}>
                      <p className="mb-2 text-sm font-medium">
                        {c === "ssn_front" ? "Front" : "Back"}
                      </p>
                      {doc ? (
                        <FileCard
                          doc={doc}
                          readOnly={readOnly}
                          busy={busy}
                          onDelete={() => setToDelete(doc)}
                          replace={readOnly ? undefined : (files) => void upload(c, files)}
                        />
                      ) : readOnly ? (
                        <Empty />
                      ) : (
                        <DropZone
                          label={`Upload ${c === "ssn_front" ? "front" : "back"} photo`}
                          uploading={uploading[c] ?? []}
                          onFiles={(files) => void upload(c, files)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </Block>

            {(
              [
                [
                  "pay_stub",
                  2,
                  "Pay stubs",
                  "Proof of income from your job for the last 2 months.",
                  done.pay,
                ],
                [
                  "credit_report",
                  3,
                  "Credit report",
                  "Upload your most recent credit report.",
                  done.credit,
                ],
              ] as const
            ).map(([c, n, t, hint, complete]) => {
              const items = byCategory(c);
              const max = DOCUMENT_RULES[c].max;
              return (
                <Block key={c} n={n} title={t} hint={hint} complete={complete}>
                  {items.length > 1 && !readOnly && (
                    <p className="mb-2 text-xs text-muted-foreground">
                      Drag the files or use the arrows to change their order.
                    </p>
                  )}
                  <SortableList
                    items={items}
                    readOnly={readOnly}
                    busy={busy}
                    onMove={(from, to) => moveTo(c, from, to)}
                    onDelete={setToDelete}
                  />
                  {readOnly && !items.length && <Empty />}
                  {!readOnly && items.length < max && (
                    <DropZone
                      multiple
                      label={items.length ? "Add more files" : "Upload files"}
                      sub={`${items.length} of ${max} files`}
                      uploading={uploading[c] ?? []}
                      onFiles={(files) => void upload(c, files)}
                    />
                  )}
                </Block>
              );
            })}
          </>
        )}
      </div>

      <AlertDialog open={Boolean(toDelete)} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this file?</AlertDialogTitle>
            <AlertDialogDescription>
              "{toDelete?.file_name}" will be permanently deleted. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                const doc = toDelete;
                setToDelete(null);
                if (doc) void run(() => remove({ data: { id: doc.id } }), "File deleted.");
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function Block({
  n,
  title,
  hint,
  complete,
  action,
  children,
}: {
  n: number;
  title: string;
  hint: string;
  complete: boolean;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-start gap-3">
        <span
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold",
            complete ? "bg-success text-white" : "bg-muted text-foreground",
          )}
          aria-hidden="true"
        >
          {complete ? <CheckCircle2 className="size-4" /> : n}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">
            {title}
            {complete && <span className="sr-only"> (complete)</span>}
          </h3>
          <p className="text-sm text-muted-foreground">{hint}</p>
        </div>
        {action}
      </div>
      <div className="space-y-3 sm:pl-10">{children}</div>
    </div>
  );
}

function Empty() {
  return <p className="text-sm text-muted-foreground">No file uploaded.</p>;
}

function DropZone({
  label,
  sub,
  multiple = false,
  uploading,
  onFiles,
}: {
  label: string;
  sub?: string;
  multiple?: boolean;
  uploading: string[];
  onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  function drop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    if (e.dataTransfer.files.length) onFiles(Array.from(e.dataTransfer.files));
  }
  return (
    <div>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setOver(true);
          }
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={cn(
          "flex w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors",
          over
            ? "border-primary bg-primary/5"
            : "border-border hover:border-primary hover:bg-muted/40",
        )}
      >
        <Upload className="size-5 text-brand-blue" aria-hidden="true" />
        <span className="text-sm font-medium">{label}</span>
        <span className="text-xs text-muted-foreground">
          Tap to choose{multiple ? " (several at once)" : ""} or drag here{sub ? ` · ${sub}` : ""}
        </span>
      </button>
      <input
        ref={input}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        accept={DOCUMENT_ACCEPT}
        multiple={multiple}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
      {uploading.map((name, i) => (
        <p
          key={`${name}-${i}`}
          className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"
          role="status"
        >
          <Loader2 className="size-4 animate-spin" /> Uploading {name}…
        </p>
      ))}
    </div>
  );
}

function FileCard({
  doc,
  readOnly,
  busy,
  onDelete,
  replace,
  handle,
}: {
  doc: ApplicationDocument;
  readOnly: boolean;
  busy: boolean;
  onDelete: () => void;
  replace?: ((files: File[]) => void) | undefined;
  handle?: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-background p-3">
      {handle}
      <a
        href={doc.url ?? undefined}
        target="_blank"
        rel="noreferrer"
        className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted"
        aria-label={`Open ${doc.file_name}`}
      >
        {doc.url && isImage(doc) ? (
          <img src={doc.url} alt="" className="size-full object-cover" />
        ) : (
          <FileText className="size-6 text-brand-blue" aria-hidden="true" />
        )}
      </a>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium" title={doc.file_name}>
          {doc.file_name}
        </p>
        <p className="text-xs text-muted-foreground">
          {formatBytes(doc.size_bytes)} · {new Date(doc.created_at).toLocaleDateString("en-US")}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {doc.url && (
          <Button asChild type="button" variant="ghost" size="icon" title="View">
            <a href={doc.url} target="_blank" rel="noreferrer" aria-label={`View ${doc.file_name}`}>
              <Eye />
            </a>
          </Button>
        )}
        {replace && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              title="Replace"
              aria-label={`Replace ${doc.file_name}`}
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              <Upload />
            </Button>
            <input
              ref={input}
              type="file"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              accept={DOCUMENT_ACCEPT}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (files.length) replace(files);
              }}
            />
          </>
        )}
        {!readOnly && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            title="Delete"
            aria-label={`Delete ${doc.file_name}`}
            disabled={busy}
            onClick={onDelete}
            className="text-destructive hover:text-destructive"
          >
            <Trash2 />
          </Button>
        )}
      </div>
    </div>
  );
}

function SortableList({
  items,
  readOnly,
  busy,
  onMove,
  onDelete,
}: {
  items: ApplicationDocument[];
  readOnly: boolean;
  busy: boolean;
  onMove: (from: number, to: number) => void;
  onDelete: (doc: ApplicationDocument) => void;
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  if (!items.length) return null;
  return (
    <ol className="space-y-2">
      {items.map((doc, i) => (
        <li
          key={doc.id}
          draggable={!readOnly && !busy && items.length > 1}
          onDragStart={(e) => {
            setDragging(i);
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragOver={(e) => {
            if (dragging === null) return;
            e.preventDefault();
            setTarget(i);
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (dragging !== null) onMove(dragging, i);
            setDragging(null);
            setTarget(null);
          }}
          onDragEnd={() => {
            setDragging(null);
            setTarget(null);
          }}
          className={cn(
            "rounded-lg",
            dragging === i && "opacity-50",
            target === i && dragging !== i && "ring-2 ring-primary",
          )}
        >
          <FileCard
            doc={doc}
            readOnly={readOnly}
            busy={busy}
            onDelete={() => onDelete(doc)}
            handle={
              !readOnly && items.length > 1 ? (
                <div className="flex shrink-0 flex-col items-center">
                  <button
                    type="button"
                    className="rounded p-0.5 hover:bg-muted disabled:opacity-30"
                    aria-label={`Move ${doc.file_name} up`}
                    disabled={busy || i === 0}
                    onClick={() => onMove(i, i - 1)}
                  >
                    <ArrowUp className="size-4" />
                  </button>
                  <GripVertical
                    className="hidden size-4 cursor-grab text-muted-foreground sm:block"
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    className="rounded p-0.5 hover:bg-muted disabled:opacity-30"
                    aria-label={`Move ${doc.file_name} down`}
                    disabled={busy || i === items.length - 1}
                    onClick={() => onMove(i, i + 1)}
                  >
                    <ArrowDown className="size-4" />
                  </button>
                </div>
              ) : (
                <span className="w-5 shrink-0 text-center text-sm font-semibold text-muted-foreground">
                  {i + 1}
                </span>
              )
            }
          />
        </li>
      ))}
    </ol>
  );
}
