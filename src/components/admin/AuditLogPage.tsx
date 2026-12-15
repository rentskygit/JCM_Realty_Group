import { useState } from "react";
import { DateInput } from "@/components/ui/date-input";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AUDIT_ACTIONS,
  AUDIT_PAGE_SIZE,
  auditActionLabel,
  auditFilters,
  type AuditFilters,
} from "@/lib/audit";
import { auditLogQuery } from "@/lib/audit-query";

const when = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/New_York",
});
function summary(details: unknown) {
  if (!details || typeof details !== "object") return "";
  return Object.entries(details as Record<string, unknown>)
    .filter(([, value]) => value !== null && value !== "" && typeof value !== "object")
    .map(([key, value]) => `${key.replace(/_/g, " ")}: ${String(value)}`)
    .join(" · ");
}

export function AuditLogPage({ filters }: { filters: AuditFilters }) {
  const { data } = useSuspenseQuery(auditLogQuery(filters));
  const navigate = useNavigate();
  const [draft, setDraft] = useState(filters);
  const pages = Math.max(1, Math.ceil(data.total / AUDIT_PAGE_SIZE));
  const go = (next: Partial<AuditFilters>) =>
    void navigate({ to: "/admin/audit-log", search: auditFilters.parse({ ...filters, ...next }) });
  return (
    <div>
      <h1 className="text-3xl">Audit log</h1>
      <p className="mt-2 text-muted-foreground">
        Every change Super Admin makes inside a company, and sensitive changes made by any user.
      </p>
      <form
        className="mt-6 grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-5"
        onSubmit={(e) => {
          e.preventDefault();
          go({ ...draft, page: 1 });
        }}
      >
        <div className="min-w-0 space-y-2">
          <Label htmlFor="audit-company">Company</Label>
          <Select
            value={draft.company}
            onValueChange={(company) => setDraft({ ...draft, company })}
          >
            <SelectTrigger id="audit-company" className="h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All companies</SelectItem>
              {data.companies.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="audit-user">User</Label>
          <Select value={draft.actor} onValueChange={(actor) => setDraft({ ...draft, actor })}>
            <SelectTrigger id="audit-user" className="h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All users</SelectItem>
              {data.actors.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="audit-action">Action</Label>
          <Select
            value={draft.action || "all"}
            onValueChange={(action) =>
              setDraft({ ...draft, action: action === "all" ? "" : action })
            }
          >
            <SelectTrigger id="audit-action" className="h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All actions</SelectItem>
              {Object.entries(AUDIT_ACTIONS).map(([key, label]) => (
                <SelectItem key={key} value={key}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="audit-from">From</Label>
          <DateInput
            clearable
            id="audit-from"
            className="h-11"
            value={draft.from ?? ""}
            onChange={(value) => {
              const { from: _from, ...rest } = draft;
              setDraft(value ? { ...rest, from: value } : rest);
            }}
          />
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="audit-to">To</Label>
          <DateInput
            clearable
            id="audit-to"
            className="h-11"
            value={draft.to ?? ""}
            onChange={(value) => {
              const { to: _to, ...rest } = draft;
              setDraft(value ? { ...rest, to: value } : rest);
            }}
          />
        </div>
        <div className="flex gap-3 sm:col-span-2 xl:col-span-5">
          <Button type="submit">
            <Search /> Filter
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const cleared = auditFilters.parse({});
              setDraft(cleared);
              void navigate({ to: "/admin/audit-log", search: cleared });
            }}
          >
            <X /> Clear
          </Button>
        </div>
      </form>
      <div className="mt-6 overflow-x-auto border-y border-border">
        <Table className="min-w-[760px]">
          <TableHeader>
            <TableRow>
              {["Date", "Company", "User", "Action", "Details"].map((label) => (
                <TableHead key={label}>{label}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="whitespace-nowrap">
                  {when.format(new Date(row.created_at))}
                </TableCell>
                <TableCell>{row.company}</TableCell>
                <TableCell>{row.actor}</TableCell>
                <TableCell className="font-medium">{auditActionLabel(row.action)}</TableCell>
                <TableCell className="max-w-96 whitespace-normal break-words text-sm text-muted-foreground">
                  {summary(row.details) || "—"}
                </TableCell>
              </TableRow>
            ))}
            {!data.rows.length && (
              <TableRow>
                <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
                  No actions recorded yet.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>
          {data.total} {data.total === 1 ? "action" : "actions"}
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={filters.page <= 1}
            onClick={() => go({ page: filters.page - 1 })}
          >
            Previous
          </Button>
          <span>
            Page {Math.min(filters.page, pages)} of {pages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={filters.page >= pages}
            onClick={() => go({ page: filters.page + 1 })}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
