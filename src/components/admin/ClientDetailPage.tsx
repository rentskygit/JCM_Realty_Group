import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  Circle,
  FileCheck2,
  FileText,
  FolderOpen,
  Info,
  Loader2,
  Mail,
  Phone,
  Plus,
  Send,
  StickyNote,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import {
  addClientNote,
  deleteClientNote,
  getClientOverview,
  getClientProgress,
  listClientNotes,
} from "@/lib/clients.functions";
import { formatClientPhone } from "@/lib/clients";
import { ApplicationDocuments } from "@/components/applications/ApplicationDocuments";
import { ClientStatusPanel } from "@/components/admin/ClientStatusPanel";
import { OwnerReviewPanel } from "@/components/admin/OwnerReviewPanel";
import { cn } from "@/lib/utils";

const allShowings = {
  status: "all",
  dateFrom: "",
  dateTo: "",
  propertyId: "all",
  sort: "desc",
} as const;

function Loading() {
  return (
    <p className="flex items-center gap-2 p-6 text-sm text-muted-foreground" role="status">
      <Loader2 className="size-4 animate-spin" /> Loading…
    </p>
  );
}

function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-lg border border-border bg-card p-5 sm:p-6", className)}>
      {children}
    </div>
  );
}

function formatDate(value: string | null, withTime?: string) {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  const text = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return withTime ? `${text} · ${withTime}` : text;
}

// Vista del cliente dentro de la página de Clients: Info, Documents (solo staff autorizado) y Notes.
export function ClientView({ id, onBack }: { id: string; onBack: () => void }) {
  const { hasModule } = useAuth();
  // Documents solo existe para Super Admin, Admin y Manager (permiso documents_all).
  const canSeeDocuments = hasModule("documents_all");
  // Enviar la aplicación al dueño de la propiedad (equipo de JCM con Applications).
  const canSendToOwner = hasModule("applications");
  const getClient = useServerFn(getClientOverview);
  const client = useQuery({
    queryKey: ["clients", "overview", id],
    queryFn: () => getClient({ data: { id } }),
  });

  return (
    <section aria-label="Client details" className="space-y-5">
      <Button type="button" variant="ghost" size="sm" className="-ml-3" onClick={onBack}>
        <ArrowLeft /> Back to clients
      </Button>
      {client.isPending ? (
        <Loading />
      ) : client.error || !client.data ? (
        <Panel>
          <p role="alert" className="text-sm text-destructive">
            {client.error instanceof Error ? client.error.message : "Couldn't load this client."}
          </p>
        </Panel>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground">
              {(client.data.name || client.data.email || "?").charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-2xl">{client.data.name || "Client"}</h2>
              <p className="text-sm text-muted-foreground">
                Client since {formatDate(client.data.created_at)}
              </p>
            </div>
          </div>

          <Tabs defaultValue="info">
            <TabsList className="h-auto w-full justify-start overflow-x-auto sm:w-auto">
              <TabsTrigger value="info" className="gap-2 px-4">
                <Info className="size-4" /> Info
              </TabsTrigger>
              {canSeeDocuments && (
                <TabsTrigger value="documents" className="gap-2 px-4">
                  <FolderOpen className="size-4" /> Documents
                </TabsTrigger>
              )}
              {canSendToOwner && (
                <TabsTrigger value="owner" className="gap-2 px-4">
                  <Send className="size-4" /> Owner review
                </TabsTrigger>
              )}
              <TabsTrigger value="notes" className="gap-2 px-4">
                <StickyNote className="size-4" /> Notes
              </TabsTrigger>
            </TabsList>
            <TabsContent value="info" className="mt-5">
              <InfoTab client={client.data} />
            </TabsContent>
            {canSeeDocuments && (
              <TabsContent value="documents" className="mt-5">
                <ApplicationDocuments userId={client.data.id} title="Client documents" />
              </TabsContent>
            )}
            {canSendToOwner && (
              <TabsContent value="owner" className="mt-5">
                <Panel>
                  <OwnerReviewPanel
                    clientId={client.data.id}
                    hasApplication={Boolean(client.data.application_id)}
                    defaultPropertyId={client.data.property_id}
                  />
                </Panel>
              </TabsContent>
            )}
            <TabsContent value="notes" className="mt-5">
              <NotesTab clientId={client.data.id} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </section>
  );
}

type Overview = Awaited<ReturnType<typeof getClientOverview>>;

function InfoTab({ client }: { client: Overview }) {
  const { hasModule } = useAuth();
  const getProgress = useServerFn(getClientProgress);
  const progress = useQuery({
    queryKey: ["clients", "progress", client.id],
    queryFn: () => getProgress({ data: { id: client.id } }),
  });
  const showings = progress.data?.showings ?? 0;
  const next = progress.data?.nextShowing ?? null;

  const steps: {
    key: string;
    title: string;
    done: boolean;
    detail: string;
    icon: ReactNode;
    action: ReactNode;
  }[] = [
    {
      key: "qualification",
      title: "Qualification",
      done: Boolean(client.qualification_id),
      detail: client.qualification_id ? "Completed" : "Not completed yet",
      icon: <FileCheck2 className="size-5" />,
      action: !hasModule("qualifications") ? null : client.qualification_id ? (
        <Button asChild size="sm" variant="outline">
          <Link to="/admin/qualifications/$id" params={{ id: client.qualification_id }}>
            View qualification
          </Link>
        </Button>
      ) : (
        <Button asChild size="sm" variant="ghost">
          <Link to="/admin/qualifications/new">
            <Plus /> Create
          </Link>
        </Button>
      ),
    },
    {
      key: "showings",
      title: "Showings",
      done: showings > 0,
      detail: progress.isPending
        ? "Loading…"
        : showings === 0
          ? "No showings scheduled"
          : `${showings} ${showings === 1 ? "showing" : "showings"}${next ? ` · next ${formatDate(next.date, next.time)}` : ""}`,
      icon: <CalendarCheck className="size-5" />,
      action:
        hasModule("showings") && showings > 0 ? (
          <Button asChild size="sm" variant="outline">
            <Link to="/admin/showings/$userId" params={{ userId: client.id }} search={allShowings}>
              View showings
            </Link>
          </Button>
        ) : null,
    },
    {
      key: "application",
      title: "Application",
      done: Boolean(client.application_id),
      detail: client.application_id ? "Completed" : "Not completed yet",
      icon: <FileText className="size-5" />,
      action: !hasModule("applications") ? null : client.application_id ? (
        <Button asChild size="sm" variant="outline">
          <Link to="/admin/applications/$id" params={{ id: client.application_id }}>
            View application
          </Link>
        </Button>
      ) : (
        <Button asChild size="sm" variant="ghost">
          <Link to="/admin/applications/new">
            <Plus /> Create
          </Link>
        </Button>
      ),
    },
  ];
  const completed = steps.filter((s) => s.done).length;

  return (
    <div className="space-y-5">
      <ClientStatusPanel
        clientId={client.id}
        clientName={client.name || client.email || "This client"}
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Panel>
          <h3 className="mb-4 font-semibold">Contact information</h3>
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="text-muted-foreground">Email</dt>
              <dd className="mt-0.5 break-all">
                {client.email ? (
                  <a
                    href={`mailto:${client.email}`}
                    className="inline-flex items-center gap-1.5 hover:underline"
                  >
                    <Mail className="size-4 shrink-0" /> {client.email}
                  </a>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Phone</dt>
              <dd className="mt-0.5">
                {client.phone ? (
                  <a
                    href={`tel:${client.phone}`}
                    className="inline-flex items-center gap-1.5 hover:underline"
                  >
                    <Phone className="size-4 shrink-0" /> {formatClientPhone(client.phone)}
                  </a>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Assigned agent</dt>
              <dd className="mt-0.5">{client.agent ?? "Not assigned"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Property of interest</dt>
              <dd className="mt-0.5">{client.property ?? "—"}</dd>
            </div>
          </dl>
        </Panel>

        <Panel>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="font-semibold">Rental process</h3>
            <Badge variant="secondary">{completed} of 3 completed</Badge>
          </div>
          <ol className="space-y-3">
            {steps.map((step) => (
              <li
                key={step.key}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-4"
              >
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-full",
                    step.done ? "bg-success/15 text-success" : "bg-muted text-muted-foreground",
                  )}
                >
                  {step.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-medium">
                    {step.title}
                    {step.done ? (
                      <CheckCircle2 className="size-4 text-success" aria-label="Completed" />
                    ) : (
                      <Circle className="size-4 text-muted-foreground" aria-label="Pending" />
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">{step.detail}</p>
                </div>
                {step.action}
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </div>
  );
}

function NotesTab({ clientId }: { clientId: string }) {
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const list = useServerFn(listClientNotes);
  const add = useServerFn(addClientNote);
  const remove = useServerFn(deleteClientNote);
  const key = ["clients", "notes", clientId];
  const notes = useQuery({ queryKey: key, queryFn: () => list({ data: { clientId } }) });
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(
    action: () => Promise<Awaited<ReturnType<typeof listClientNotes>>>,
    ok: string,
  ) {
    setBusy(true);
    try {
      qc.setQueryData(key, await action());
      toast.success(ok);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <Panel>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const body = text.trim();
            if (!body) return;
            void run(() => add({ data: { clientId, body } }), "Note added").then(
              (saved) => saved && setText(""),
            );
          }}
        >
          <Label htmlFor="client-note">New note</Label>
          <Textarea
            id="client-note"
            rows={5}
            maxLength={2000}
            placeholder="Write an internal note about this client…"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              Only staff can see notes. {text.length}/2000
            </span>
            <Button type="submit" disabled={busy || !text.trim()}>
              <Plus /> Add note
            </Button>
          </div>
        </form>
      </Panel>
      <Panel>
        <h3 className="mb-4 font-semibold">Notes</h3>
        {notes.isPending ? (
          <Loading />
        ) : notes.error ? (
          <p role="alert" className="text-sm text-destructive">
            {notes.error instanceof Error ? notes.error.message : "Couldn't load notes."}
          </p>
        ) : !notes.data?.length ? (
          <p className="text-sm text-muted-foreground">No notes yet.</p>
        ) : (
          <ul className="space-y-3">
            {notes.data.map((n) => (
              <li key={n.id} className="rounded-lg border border-border p-4">
                <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{n.author}</span>
                  <span>·</span>
                  <time dateTime={n.created_at}>
                    {new Date(n.created_at).toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </time>
                  {(n.author_id === user?.id || isAdmin) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="ml-auto size-7 text-destructive hover:text-destructive"
                      aria-label="Delete note"
                      title="Delete note"
                      disabled={busy}
                      onClick={() => void run(() => remove({ data: { id: n.id } }), "Note deleted")}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
                <p className="whitespace-pre-line text-sm leading-6">{n.body}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
