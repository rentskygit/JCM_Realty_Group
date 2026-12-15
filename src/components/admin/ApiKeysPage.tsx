import { useState } from "react";
import { DateInput } from "@/components/ui/date-input";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  BookOpen,
  Check,
  Copy,
  Eye,
  KeyRound,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  API_ACCESS,
  API_ACCESS_HELP,
  API_ACCESS_LABELS,
  API_LOGS_PAGE_SIZE,
  RATE_LIMIT_PER_MINUTE,
  apiKeyStatus,
  type ApiAccess,
} from "@/lib/api-keys";
import { API_BASE_URL } from "@/lib/api-docs";
import { createApiKey, listApiKeys, listApiLogs, revokeApiKey } from "@/lib/api-keys.functions";

const when = (v: string | null) =>
  v
    ? new Date(v).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";
const day = (v: string | null) =>
  v
    ? new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : "Never";
function tomorrow() {
  const d = new Date(Date.now() + 86_400_000);
  return d.toISOString().slice(0, 10);
}

const STATUS_STYLE = {
  active: "border-success/30 bg-success/10 text-success",
  expired: "border-warning-border bg-warning text-warning-foreground",
  revoked: "border-destructive/30 bg-destructive/10 text-destructive",
} as const;
const STATUS_LABEL = { active: "Active", expired: "Expired", revoked: "Revoked" } as const;

function AccessBadge({ access }: { access: ApiAccess }) {
  const Icon = access === "read" ? Eye : Pencil;
  return (
    <Badge variant="outline" className="gap-1 whitespace-nowrap">
      <Icon className="size-3" aria-hidden="true" />
      {API_ACCESS_LABELS[access]}
    </Badge>
  );
}

export function ApiKeysPage() {
  const qc = useQueryClient();
  const load = useServerFn(listApiKeys);
  const create = useServerFn(createApiKey);
  const revoke = useServerFn(revokeApiKey);
  const keys = useQuery({ queryKey: ["api-keys"], queryFn: () => load() });
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [access, setAccess] = useState<ApiAccess>("read");
  const [expiresOn, setExpiresOn] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [revoking, setRevoking] = useState<{ id: string; name: string } | null>(null);

  const data = keys.data;
  const chooseCompany = Boolean(data?.platform && !data.companyId);

  function openCreate() {
    setName("");
    setAccess("read");
    setExpiresOn("");
    setCompanyId("");
    setError("");
    setCreating(true);
  }
  async function submit() {
    setError("");
    if (!name.trim()) return setError("Give the key a name.");
    if (chooseCompany && !companyId) return setError("Select the company this key belongs to.");
    setSaving(true);
    try {
      const r = await create({
        data: {
          name: name.trim(),
          access,
          expiresOn: expiresOn || null,
          companyId: companyId || null,
        },
      });
      setCreating(false);
      setNewKey(r.key);
      setCopied(false);
      await qc.invalidateQueries({ queryKey: ["api-keys"] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't create the key.");
    } finally {
      setSaving(false);
    }
  }
  async function copy() {
    if (!newKey) return;
    try {
      await navigator.clipboard.writeText(newKey);
      setCopied(true);
      toast.success("Key copied.");
    } catch {
      toast.error("Couldn't copy. Select the key and copy it manually.");
    }
  }
  async function confirmRevoke() {
    if (!revoking) return;
    try {
      await revoke({ data: { id: revoking.id } });
      toast.success(`"${revoking.name}" was revoked. It stops working right away.`);
      await qc.invalidateQueries({ queryKey: ["api-keys"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't revoke the key.");
    } finally {
      setRevoking(null);
    }
  }

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl">API</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Connect your own systems to JCM Realty Group. Each key acts with the same permissions as
            the company owner.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <a href="/developers/api" target="_blank" rel="noreferrer">
              <BookOpen />
              API documentation
            </a>
          </Button>
          <Button onClick={openCreate} disabled={!data}>
            <Plus />
            Create key
          </Button>
        </div>
      </div>

      <div className="mb-8 grid gap-3 rounded-lg border border-border p-4 text-sm sm:grid-cols-3">
        <div>
          <p className="text-muted-foreground">Base URL</p>
          <code className="mt-1 block break-all font-mono text-xs">{API_BASE_URL}</code>
        </div>
        <div>
          <p className="text-muted-foreground">Authentication</p>
          <code className="mt-1 block font-mono text-xs">Authorization: Bearer jcm_…</code>
        </div>
        <div>
          <p className="text-muted-foreground">Limit</p>
          <p className="mt-1">{RATE_LIMIT_PER_MINUTE} requests per minute per key</p>
        </div>
      </div>

      <Tabs defaultValue="keys">
        <TabsList>
          <TabsTrigger value="keys">Keys</TabsTrigger>
          <TabsTrigger value="usage">Usage history</TabsTrigger>
        </TabsList>
        <TabsContent value="keys" className="mt-4">
          {keys.isError && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              {keys.error instanceof Error ? keys.error.message : "Couldn't load the keys."}
            </p>
          )}
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted">
                <tr>
                  {data?.platform && !data.companyId && (
                    <th className="p-4 font-medium">Company</th>
                  )}
                  <th className="p-4 font-medium">Name</th>
                  <th className="p-4 font-medium">Type</th>
                  <th className="p-4 font-medium">Key</th>
                  <th className="p-4 font-medium">Status</th>
                  <th className="p-4 font-medium">Created</th>
                  <th className="p-4 font-medium">Expires</th>
                  <th className="p-4 font-medium">Last used</th>
                  <th className="p-4 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {(data?.keys ?? []).map((k) => {
                  const status = apiKeyStatus({ revoked_at: k.revokedAt, expires_at: k.expiresAt });
                  return (
                    <tr key={k.id} className="border-b border-border last:border-0">
                      {data?.platform && !data.companyId && (
                        <td className="p-4">{k.companyName}</td>
                      )}
                      <td className="p-4 font-medium">{k.name}</td>
                      <td className="p-4">
                        <AccessBadge access={k.access} />
                      </td>
                      <td className="p-4">
                        <code className="font-mono text-xs">{k.prefix}…</code>
                      </td>
                      <td className="p-4">
                        <Badge variant="outline" className={STATUS_STYLE[status]}>
                          {STATUS_LABEL[status]}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap p-4">
                        {day(k.createdAt)}
                        {k.createdBy && (
                          <span className="block text-xs text-muted-foreground">
                            by {k.createdBy}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap p-4">{day(k.expiresAt)}</td>
                      <td className="whitespace-nowrap p-4">
                        {k.lastUsedAt ? when(k.lastUsedAt) : "Never"}
                        {k.lastUsedIp && (
                          <span className="block text-xs text-muted-foreground">
                            {k.lastUsedIp}
                          </span>
                        )}
                      </td>
                      <td className="p-4">
                        {status !== "revoked" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                            onClick={() => setRevoking({ id: k.id, name: k.name })}
                          >
                            <Trash2 />
                            Revoke
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {data && !data.keys.length && (
                  <tr>
                    <td colSpan={9} className="p-12 text-center text-muted-foreground">
                      <KeyRound className="mx-auto mb-3 size-8 opacity-50" aria-hidden="true" />
                      No API keys yet. Create one to connect your systems.
                    </td>
                  </tr>
                )}
                {keys.isPending && (
                  <tr>
                    <td colSpan={9} className="p-12 text-center text-muted-foreground">
                      Loading keys…
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </TabsContent>
        <TabsContent value="usage" className="mt-4">
          <UsageHistory keys={(data?.keys ?? []).map((k) => ({ id: k.id, name: k.name }))} />
        </TabsContent>
      </Tabs>

      {/* Crear llave */}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create API key</DialogTitle>
            <DialogDescription>
              The key will act with the same permissions as the company owner.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-5">
            {chooseCompany && (
              <div className="space-y-2">
                <Label htmlFor="key-company">Company</Label>
                <Select value={companyId} onValueChange={setCompanyId}>
                  <SelectTrigger id="key-company">
                    <SelectValue placeholder="Select a company" />
                  </SelectTrigger>
                  <SelectContent>
                    {(data?.companies ?? []).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="key-name">Name</Label>
              <Input
                id="key-name"
                maxLength={80}
                placeholder="e.g. Website integration"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">Key type</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {API_ACCESS.map((a) => {
                  const Icon = a === "read" ? Eye : Pencil;
                  const selected = access === a;
                  return (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setAccess(a)}
                      className={`rounded-lg border p-3 text-left text-sm transition-colors ${
                        selected
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-border hover:bg-muted"
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <Icon className="size-4" aria-hidden="true" />
                        {API_ACCESS_LABELS[a]}
                      </span>
                      <span className="mt-1 block text-muted-foreground">{API_ACCESS_HELP[a]}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <div className="space-y-2">
              <Label htmlFor="key-expires">Expires on (optional)</Label>
              <DateInput
                clearable
                id="key-expires"
                min={tomorrow()}
                value={expiresOn}
                onChange={(value) => setExpiresOn(value)}
              />
              <p className="text-xs text-muted-foreground">
                Leave it empty for a key that doesn't expire.
              </p>
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} disabled={saving}>
              {saving ? "Creating…" : "Create key"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Llave creada: se muestra una sola vez */}
      <Dialog open={Boolean(newKey)} onOpenChange={(open) => !open && setNewKey(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Copy your API key</DialogTitle>
            <DialogDescription>
              This is the only time the full key is shown. Store it somewhere safe.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-lg border border-border bg-muted p-3">
            <code className="min-w-0 flex-1 break-all font-mono text-xs">{newKey}</code>
            <Button size="sm" variant="outline" onClick={() => void copy()}>
              {copied ? <Check /> : <Copy />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <p className="flex gap-2 text-sm text-muted-foreground">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Don't share it in emails or chats, and use it only from your servers, never in a web
            page or app that others can open. If it leaks, revoke it and create a new one.
          </p>
          <DialogFooter>
            <Button onClick={() => setNewKey(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revocar */}
      <AlertDialog open={Boolean(revoking)} onOpenChange={(open) => !open && setRevoking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke "{revoking?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Any system using this key stops working right away. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void confirmRevoke()}
            >
              Revoke key
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function statusStyle(status: number) {
  if (status < 300) return "text-success";
  if (status < 500) return "text-warning-foreground";
  return "text-destructive";
}

function UsageHistory({ keys }: { keys: { id: string; name: string }[] }) {
  const load = useServerFn(listApiLogs);
  const [keyId, setKeyId] = useState("all");
  const [page, setPage] = useState(1);
  const logs = useQuery({
    queryKey: ["api-logs", keyId, page],
    queryFn: () => load({ data: { keyId: keyId === "all" ? null : keyId, page } }),
  });
  const names = new Map(keys.map((k) => [k.id, k.name]));
  const pages = Math.max(1, Math.ceil((logs.data?.total ?? 0) / API_LOGS_PAGE_SIZE));
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Label htmlFor="log-key" className="text-sm">
          Key
        </Label>
        <Select
          value={keyId}
          onValueChange={(v) => {
            setKeyId(v);
            setPage(1);
          }}
        >
          <SelectTrigger id="log-key" className="w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All keys</SelectItem>
            {keys.map((k) => (
              <SelectItem key={k.id} value={k.id}>
                {k.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-sm text-muted-foreground">History is kept for 90 days.</span>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted">
            <tr>
              <th className="p-3 font-medium">Date</th>
              <th className="p-3 font-medium">Key</th>
              <th className="p-3 font-medium">Request</th>
              <th className="p-3 font-medium">Result</th>
              <th className="p-3 font-medium">IP</th>
              <th className="p-3 font-medium">Time</th>
            </tr>
          </thead>
          <tbody>
            {(logs.data?.rows ?? []).map((l) => (
              <tr key={l.id} className="border-b border-border last:border-0">
                <td className="whitespace-nowrap p-3">{when(l.createdAt)}</td>
                <td className="p-3">{(l.keyId && names.get(l.keyId)) || "—"}</td>
                <td className="p-3">
                  <code className="font-mono text-xs">
                    <span className="font-semibold">{l.method}</span> {l.path}
                  </code>
                </td>
                <td className={`p-3 font-medium ${statusStyle(l.status)}`}>{l.status}</td>
                <td className="p-3 text-muted-foreground">{l.ip ?? "—"}</td>
                <td className="whitespace-nowrap p-3 text-muted-foreground">
                  {l.durationMs != null ? `${l.durationMs} ms` : "—"}
                </td>
              </tr>
            ))}
            {logs.data && !logs.data.rows.length && (
              <tr>
                <td colSpan={6} className="p-10 text-center text-muted-foreground">
                  No requests yet.
                </td>
              </tr>
            )}
            {logs.isError && (
              <tr>
                <td colSpan={6} className="p-10 text-center text-destructive">
                  {logs.error instanceof Error ? logs.error.message : "Couldn't load the history."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          {logs.data?.total ?? 0} request{logs.data?.total === 1 ? "" : "s"}
        </span>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <span>
            Page {page} of {pages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= pages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
