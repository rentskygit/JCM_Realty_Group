import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Plus, Search, Check, X } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { CompanyCell } from "@/components/admin/CompanySwitcher";
import { useAllCompanies, useSwitchCompany } from "@/hooks/useCompany";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectItem } from "@/components/ui/select";
import { showingClientsQuery, showingAgentsQuery } from "@/lib/showings-query";
import {
  showingClientsFilters,
  clientShowingsFilters,
  STAFF_SHOWINGS_PAGE_SIZE,
  type ShowingClientsFilters,
} from "@/lib/showings";
import { ShowingSelect, ShowingPagination } from "./ShowingControls";
import { QuickShowingDialog } from "./QuickShowingDialog";
import { AdviserSelect } from "./AdviserSelect";
export function StaffShowingsPage({ filters }: { filters: ShowingClientsFilters }) {
  const { data } = useSuspenseQuery(showingClientsQuery(filters));
  const { data: agents } = useSuspenseQuery(showingAgentsQuery);
  const { hasModule } = useAuth();
  const allCompanies = useAllCompanies();
  const switchCompany = useSwitchCompany();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(filters);
  const [newShowing, setNewShowing] = useState(false);
  function apply() {
    const p = showingClientsFilters.safeParse({ ...draft, page: 1 });
    if (!p.success) {
      toast.error("Please check the filters.");
      return;
    }
    void navigate({ to: "/admin/showings", search: p.data });
  }
  return (
    <div>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl">Showings</h1>
        <Button onClick={() => setNewShowing(true)}>
          <Plus />
          New showing
        </Button>
      </div>
      <form
        className="mb-8 space-y-5 border-y border-border py-6"
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="space-y-2">
            <Label htmlFor="showings-search">Search</Label>
            <Input
              id="showings-search"
              className="h-11"
              placeholder="Name or email…"
              maxLength={100}
              value={draft.search}
              onChange={(e) => setDraft({ ...draft, search: e.target.value })}
            />
          </div>
          {hasModule("showings_all") && (
            <ShowingSelect
              label="Adviser"
              value={draft.adviser}
              onChange={(v) => setDraft({ ...draft, adviser: v })}
            >
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="unassigned">Unassigned</SelectItem>
              {agents.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name ?? a.email}
                </SelectItem>
              ))}
            </ShowingSelect>
          )}
          <div className="space-y-2">
            <Label htmlFor="min-showings">Min. showings</Label>
            <Input
              id="min-showings"
              type="number"
              min={1}
              max={100000}
              className="h-11"
              value={draft.minShowings}
              onChange={(e) => setDraft({ ...draft, minShowings: Number(e.target.value) })}
            />
          </div>
          <ShowingSelect
            label="Sort"
            value={draft.sort}
            onChange={(v) => {
              const s = showingClientsFilters.shape.sort.safeParse(v);
              if (s.success) setDraft({ ...draft, sort: s.data });
            }}
          >
            <SelectItem value="latest">Latest activity</SelectItem>
            <SelectItem value="name_asc">Name A–Z</SelectItem>
            <SelectItem value="showings_desc">Most showings</SelectItem>
          </ShowingSelect>
        </div>
        <div className="flex gap-3">
          <Button type="submit">
            <Search />
            Filter
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              void navigate({ to: "/admin/showings", search: showingClientsFilters.parse({}) })
            }
          >
            <X />
            Clear
          </Button>
        </div>
      </form>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted">
            <tr>
              {[
                ...(allCompanies ? ["Company"] : []),
                "Client",
                "Showings",
                "Last scheduled",
                "Adviser",
                "Qualification",
                "Application",
                "Actions",
              ].map((t) => (
                <th key={t} className="whitespace-nowrap p-4 font-medium">
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((c) => (
              <tr key={`${c.id}-${c.company_id ?? "none"}`} className="border-b border-border last:border-0">
                {allCompanies && (
                  <td className="p-4">
                    <CompanyCell name={c.company_name} />
                  </td>
                )}
                <td className="min-w-52 p-4">
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted font-semibold">
                      {(c.name ?? "C").charAt(0)}
                    </span>
                    <div>
                      <p className="font-semibold">{c.name ?? "Client"}</p>
                      <p className="mt-1 break-all text-xs text-muted-foreground">{c.email}</p>
                    </div>
                  </div>
                </td>
                <td className="p-4 font-semibold">{c.total}</td>
                <td className="min-w-36 p-4">
                  {c.last_created
                    ? formatDistanceToNow(new Date(c.last_created), { addSuffix: true })
                    : "—"}
                </td>
                <td className="min-w-44 p-4">
                  <AdviserSelect
                    clientId={c.id}
                    clientName={c.name}
                    adviserId={c.assigned_adviser_id}
                    adviserName={c.adviser_name}
                  />
                </td>
                <td className="p-4">
                  {c.has_qualification ? (
                    <Check className="size-4 text-success" aria-label="Qualification complete" />
                  ) : (
                    "—"
                  )}
                </td>
                <td className="p-4">
                  {c.has_application ? (
                    <Check className="size-4 text-success" aria-label="Application complete" />
                  ) : (
                    "—"
                  )}
                </td>
                <td className="p-4">
                  <Button asChild variant="outline" size="sm">
                    <Link
                      to="/admin/showings/$userId"
                      params={{ userId: c.id }}
                      search={clientShowingsFilters.parse({})}
                      onClick={() => {
                        if (allCompanies && c.company_id) void switchCompany(c.company_id);
                      }}
                    >
                      View showings
                    </Link>
                  </Button>
                </td>
              </tr>
            ))}
            {!data.rows.length && (
              <tr>
                <td colSpan={allCompanies ? 8 : 7} className="p-12 text-center text-muted-foreground">
                  No clients match the current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <ShowingPagination
        page={filters.page}
        total={data.total}
        size={STAFF_SHOWINGS_PAGE_SIZE}
        onPage={(v) => void navigate({ to: "/admin/showings", search: { ...filters, page: v } })}
      />
      {newShowing && <QuickShowingDialog open onClose={() => setNewShowing(false)} />}
    </div>
  );
}
