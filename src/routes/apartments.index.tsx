import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { fetchActiveApartments, fetchCategories, formatRent, type ApartmentCard } from "@/lib/properties";
import { bootstrapIconClass } from "@/lib/icon-picker";
import { ApartmentsMap } from "@/components/site/ApartmentsMap";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/apartments/")({
  head: () => ({
    meta: [
      { title: "Our Apartments — JCM Realty Group" },
      { name: "description", content: "Browse available apartments for rent across Massachusetts from JCM Realty Group." },
      { property: "og:title", content: "Our Apartments — JCM Realty Group" },
      { property: "og:description", content: "Browse available apartments for rent across Massachusetts from JCM Realty Group." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ApartmentsPage,
});

function ApartmentsPage() {
  const apts = useQuery({ queryKey: ["apartments"], queryFn: fetchActiveApartments });
  const cats = useQuery({ queryKey: ["categories"], queryFn: fetchCategories });
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [view, setView] = useState<"grid" | "map">("grid");

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    apts.data?.forEach((a) => a.category_id && m.set(a.category_id, (m.get(a.category_id) ?? 0) + 1));
    return m;
  }, [apts.data]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (apts.data ?? []).filter(
      (a) =>
        (!cat || a.category_id === cat) &&
        (!term || [a.address, a.city, a.zip_code].some((v) => v?.toLowerCase().includes(term))),
    );
  }, [apts.data, q, cat]);

  const loading = apts.isLoading || cats.isLoading;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">
        <section className="bg-gradient-beige">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
            <p className="eyebrow text-copper">Listings</p>
            <h1 className="mt-3 text-4xl sm:text-5xl">Our Apartments</h1>
            <p className="mt-3 max-w-xl text-muted-foreground">Available residential rentals across Massachusetts, reviewed by our team.</p>
          </div>
        </section>

        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-center">
            <div className="relative md:w-80">
              <i className="bi bi-search absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search address, city or ZIP" className="h-10 pl-9" />
            </div>
            {loading ? (
              <div className="no-scrollbar flex gap-2 overflow-x-auto">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-8 w-24" />)}</div>
            ) : (
              <CategoryPills categories={cats.data ?? []} counts={counts} total={apts.data?.length ?? 0} active={cat} onSelect={setCat} />
            )}
            <div className="flex shrink-0 gap-1 rounded-md border border-border p-1 md:ml-auto" role="group" aria-label="View">
              {(["grid", "map"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={cn("rounded px-3 py-1 text-sm", view === v ? "bg-primary text-primary-foreground" : "hover:bg-surface")}
                >
                  <i aria-hidden="true" className={cn("bi mr-1", v === "grid" ? "bi-grid" : "bi-map")} />
                  {v === "grid" ? "Grid" : "Map"}
                </button>
              ))}
            </div>
          </div>

          {view === "map" && !apts.error && !loading && (
            <div className="mt-8">
              <ApartmentsMap apartments={filtered} />
            </div>
          )}

          {apts.error ? (
            <p className="py-20 text-center text-destructive">Couldn't load apartments. Please try again.</p>
          ) : loading ? (
            <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="overflow-hidden rounded-lg border border-border">
                  <Skeleton className="aspect-[4/3] rounded-none" />
                  <div className="space-y-3 p-5">
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-6 w-1/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-20 text-center text-muted-foreground">No apartments found. Try adjusting your filters.</p>
          ) : (
            <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((a) => <Card key={a.id} a={a} />)}
            </div>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

export type PillCategory = { id: string; name: string; icon: string | null };

export function CategoryPills({ categories, counts, total, active, onSelect }: {
  categories: PillCategory[];
  counts: Map<string, number>;
  total: number;
  active: string | null;
  onSelect: (id: string | null) => void;
}) {
  const pill = (isActive: boolean) =>
    `whitespace-nowrap rounded-md border px-3 py-1.5 text-sm transition-colors ${isActive ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary"}`;
  return (
    <div className="no-scrollbar flex gap-2 overflow-x-auto">
      <button className={pill(active === null)} onClick={() => onSelect(null)}>All ({total})</button>
      {categories.map((c) => (
        <button key={c.id} className={pill(active === c.id)} onClick={() => onSelect(c.id)}>
          <i aria-hidden="true" className={cn("bi mr-1", bootstrapIconClass(c.icon || "bi-house"))} />{c.name} ({counts.get(c.id) ?? 0})
        </button>
      ))}
    </div>
  );
}

function Card({ a }: { a: ApartmentCard }) {
  const date = a.available_date
    ? new Date(a.available_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : "Now";
  return (
    <Link to="/apartments/$slug" params={{ slug: a.slug }} className="group overflow-hidden rounded-lg border border-border transition-shadow hover:shadow-lg">
      <div className="relative aspect-[4/3] bg-border">
        {a.image_url ? (
          <img src={a.image_url} alt={a.address} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground"><i className="bi bi-image text-3xl" /></div>
        )}
        <span className="absolute left-3 top-3 rounded-md bg-background px-2 py-1 text-xs font-semibold">Available</span>
      </div>
      <div className="p-5">
        <h3 className="text-lg leading-snug">{a.address} · {a.unit_type}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{[a.city, a.state].filter(Boolean).join(", ")}</p>
        <p className="mt-3 text-xl font-bold tracking-tight">{formatRent(a.rent)}</p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {a.category_name && <span><i className="bi bi-house mr-1" />{a.category_name}</span>}
          {a.bathrooms && <span><i className="bi bi-droplet mr-1" />{a.bathrooms} bath</span>}
          <span><i className="bi bi-calendar mr-1" />{date}</span>
        </div>
        {a.amenities.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {a.amenities.slice(0, 4).map((m) => (
              <span key={m} className="rounded-md bg-surface px-2 py-1 text-xs">{m}</span>
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}
