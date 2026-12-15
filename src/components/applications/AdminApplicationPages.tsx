import { useRef, useState } from "react";
import { DateInput } from "@/components/ui/date-input";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Eye, Pencil, ArrowLeft, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  applicationsQuery,
  applicationQuery,
  applicationUsersQuery,
} from "@/lib/applications-query";
import {
  createApplication,
  updateApplication,
  checkUserApplication,
} from "@/lib/applications.functions";
import { applicationFullName, type AppData } from "@/lib/forms/application-schema";
import {
  applicationRecord,
  defaultApplicationFilters,
  type ApplicationFilters,
  type ApplicationRecord,
} from "@/lib/application-validation";
import { qualificationDate } from "@/components/qualifications/QualificationDetails";
import { useAuth } from "@/hooks/useAuth";
import { CompanyCell } from "@/components/admin/CompanySwitcher";
import { ApplicationForm } from "./ApplicationForm";
import { ApplicantTypeBadge } from "./ApplicationDetails";

export function AllApplications({ filters }: { filters: ApplicationFilters }) {
  const { data } = useSuspenseQuery(applicationsQuery(filters));
  const navigate = useNavigate();
  const [search, setSearch] = useState(filters.search);
  function filter(update: Partial<ApplicationFilters>) {
    void navigate({ to: "/admin/applications", search: { ...filters, ...update, page: 1 } });
  }
  const pages = Math.max(1, Math.ceil(data.total / 20));
  return (
    <div>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl">All Applications</h1>
        <Button asChild>
          <Link to="/admin/applications/new">
            <Plus />
            New Application
          </Link>
        </Button>
      </div>
      <div className="mb-6 grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            filter({ search });
          }}
        >
          <Label htmlFor="app-search">Search</Label>
          <div className="relative mt-2">
            <Input
              id="app-search"
              placeholder="Name, email or phone"
              maxLength={100}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pr-12"
            />
            <Button
              type="submit"
              size="icon"
              variant="ghost"
              className="absolute right-0 top-0"
              aria-label="Search applications"
              title="Search applications"
            >
              <Search />
            </Button>
          </div>
        </form>
        <div>
          <Label htmlFor="app-type">Applying as</Label>
          <Select
            value={filters.type}
            onValueChange={(v) => filter({ type: v as ApplicationFilters["type"] })}
          >
            <SelectTrigger id="app-type" className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="tenant">Tenant</SelectItem>
              <SelectItem value="guarantor">Guarantor</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {(["dateFrom", "dateTo"] as const).map((key) => (
          <div key={key}>
            <Label htmlFor={`app-${key}`}>{key === "dateFrom" ? "From" : "To"}</Label>
            <DateInput
              clearable
              id={`app-${key}`}
              value={filters[key]}
              className="mt-2 h-10"
              onChange={(value) => filter({ [key]: value })}
            />
          </div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted">
            <tr>
              {[
                ...(data.allCompanies ? ["Company"] : []),
                "Applicant",
                "Email",
                "Applying as",
                "Last edited by",
                "Last update",
                "Actions",
              ].map((h) => (
                <th key={h} className="whitespace-nowrap p-4 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => {
              const a = applicationRecord(row);
              return (
                <tr key={a.id} className="border-b border-border last:border-0">
                  {data.allCompanies && (
                    <td className="p-4">
                      <CompanyCell name={a.user_id ? data.companyNames[a.user_id] : null} />
                    </td>
                  )}
                  <td className="min-w-40 p-4 font-medium">
                    {applicationFullName(a.data) || a.applicant?.name || "—"}
                  </td>
                  <td className="max-w-64 break-all p-4">{a.applicant?.email || "—"}</td>
                  <td className="p-4">
                    <ApplicantTypeBadge data={a.data} />
                  </td>
                  <td className="p-4">{a.editor?.name || "—"}</td>
                  <td className="whitespace-nowrap p-4" title={qualificationDate(a.updated_at)}>
                    {qualificationDate(a.updated_at, true)}
                  </td>
                  <td className="p-4">
                    <div className="flex gap-1">
                      <Button asChild size="icon" variant="ghost">
                        <Link
                          to="/admin/applications/$id"
                          params={{ id: a.id }}
                          aria-label="View application"
                          title="View"
                        >
                          <Eye />
                        </Link>
                      </Button>
                      <Button asChild size="icon" variant="ghost">
                        <Link
                          to="/admin/applications/$id/edit"
                          params={{ id: a.id }}
                          aria-label="Edit application"
                          title="Edit"
                        >
                          <Pencil />
                        </Link>
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!data.rows.length && (
              <tr>
                <td
                  colSpan={data.allCompanies ? 7 : 6}
                  className="p-12 text-center text-muted-foreground"
                >
                  No applications found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 text-sm">
        <span>
          {data.total} applications · Page {filters.page} of {pages}
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous page"
            title="Previous page"
            disabled={filters.page <= 1}
            onClick={() =>
              void navigate({
                to: "/admin/applications",
                search: { ...filters, page: filters.page - 1 },
              })
            }
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next page"
            title="Next page"
            disabled={filters.page >= pages}
            onClick={() =>
              void navigate({
                to: "/admin/applications",
                search: { ...filters, page: filters.page + 1 },
              })
            }
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
    </div>
  );
}

const empty: AppData = {};

export function AdminApplicationNew() {
  return <AdminApplicationForm />;
}

export function AdminApplicationEdit({ id }: { id: string }) {
  const { data } = useSuspenseQuery(applicationQuery(id));
  return <AdminApplicationForm application={applicationRecord(data)} />;
}

function AdminApplicationForm({ application: a }: { application?: ApplicationRecord }) {
  const { data: clients } = useSuspenseQuery(applicationUsersQuery);
  const { user } = useAuth();
  const [userId, setUserId] = useState<string>(a?.user_id ?? "");
  const [existingId, setExistingId] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const check = useServerFn(checkUserApplication);
  const create = useServerFn(createApplication);
  const update = useServerFn(updateApplication);
  const qc = useQueryClient();
  const navigate = useNavigate();

  async function assign(value: string) {
    const v = ++generation.current;
    setUserId(value);
    setExistingId(null);
    setError("");
    setChecking(true);
    try {
      const existing = await check({ data: { userId: value } });
      if (v === generation.current && existing) setExistingId(existing);
    } catch (e) {
      if (v === generation.current)
        setError(e instanceof Error ? e.message : "Couldn't check application.");
    } finally {
      if (v === generation.current) setChecking(false);
    }
  }

  if (!user) return null;
  const linked = a?.user_id ? clients.find((c) => c.id === a.user_id) : undefined;

  return (
    <div className="mx-auto max-w-3xl">
      <Button asChild variant="link" className="mb-6 p-0">
        <Link to="/admin/applications" search={defaultApplicationFilters}>
          <ArrowLeft />
          All Applications
        </Link>
      </Button>
      <h1 className="mb-8 text-3xl">{a ? "Edit Application" : "New Application"}</h1>
      <div className="mb-8 rounded-lg border border-border p-5">
        <Label htmlFor="app-assignment" className="mb-3 block">
          Assign to user
          {!a && (
            <span className="ml-1 text-destructive" aria-hidden="true">
              *
            </span>
          )}
        </Label>
        {a ? (
          <>
            <p id="app-assignment" className="font-medium">
              {a.applicant?.name || linked?.name || "—"}{" "}
              <span className="text-muted-foreground">
                ({a.applicant?.email || linked?.email || "—"})
              </span>
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              User cannot be changed once created.
            </p>
          </>
        ) : (
          <Select value={userId} onValueChange={(v) => void assign(v)} disabled={checking}>
            <SelectTrigger
              id="app-assignment"
              className="h-auto min-h-12 whitespace-normal [&>span]:line-clamp-none [&>span]:text-left"
            >
              <SelectValue placeholder="— Select a user —" />
            </SelectTrigger>
            <SelectContent>
              {clients.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name || c.email} ({c.email})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {checking && (
          <p className="mt-3 text-sm text-muted-foreground" role="status">
            Checking application…
          </p>
        )}
        {error && (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>
      <ApplicationForm
        userId={user.id}
        documentsUserId={a?.user_id ?? userId}
        staff
        {...(a ? { applicationId: a.id } : {})}
        initialData={a?.data ?? empty}
        submitDisabled={checking || Boolean(error) || Boolean(existingId) || (!a && !userId)}
        onSubmit={async (data) => {
          if (!a && !userId) throw new Error("Please select a user for this application.");
          const id = a
            ? await update({ data: { id: a.id, data } })
            : await create({ data: { userId, data } });
          await qc.invalidateQueries({ queryKey: ["applications"] });
          await qc.invalidateQueries({ queryKey: ["clients"] });
          await navigate({ to: "/admin/applications/$id", params: { id } });
        }}
      />
      <Dialog
        open={Boolean(!a && existingId)}
        onOpenChange={(open) => {
          if (!open) {
            setExistingId(null);
            setUserId("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>User already has a registration</DialogTitle>
            <DialogDescription>
              This user already has an application on file. Would you like to edit it instead?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setExistingId(null);
                setUserId("");
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (existingId)
                  void navigate({ to: "/admin/applications/$id/edit", params: { id: existingId } });
              }}
            >
              Edit existing
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
