import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { fetchHomeStats } from "@/lib/properties";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "JCM Realty Group — Apartments for rent in Massachusetts" },
      { name: "description", content: "Thoughtfully curated Massachusetts apartments, responsive support, and a human renting experience." },
      { property: "og:title", content: "JCM Realty Group — Apartments for rent in Massachusetts" },
      { property: "og:description", content: "Thoughtfully curated Massachusetts apartments, responsive support, and a human renting experience." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

const steps = [
  { n: "01", icon: "bi-search", title: "Browse apartments", text: "Explore curated listings across Massachusetts with real photos and clear pricing.", cta: "View listings", to: "/apartments" },
  { n: "02", icon: "bi-clipboard-check", title: "Complete qualification", text: "Answer a few quick questions so we can match you with homes that fit.", cta: "Get started", to: "/register" },
  { n: "03", icon: "bi-file-earmark-text", title: "Submit application", text: "Apply online in minutes. No paper forms, no back-and-forth.", cta: "Create an account", to: "/register" },
  { n: "04", icon: "bi-key", title: "Get approved", text: "We review fast and keep you posted. Then it's time to move in.", cta: "Sign in", to: "/login" },
] as const;

const reasons = [
  { icon: "bi-stars", title: "Curated listings", text: "Every apartment is reviewed by our team before it goes live." },
  { icon: "bi-chat-heart", title: "Real human support", text: "Talk to people who know the property, not a chatbot." },
  { icon: "bi-eye", title: "Transparent process", text: "Clear requirements, clear pricing, and no surprise fees." },
  { icon: "bi-geo-alt", title: "Local expertise", text: "We live and work in Massachusetts and know its neighborhoods." },
];

const testimonials = [
  { quote: "The whole process felt easy. They answered every question the same day and I moved in two weeks later.", name: "Maria R.", place: "Worcester, MA" },
  { quote: "Finally a rental company that treats you like a person. The apartment was exactly like the photos.", name: "David L.", place: "Lowell, MA" },
  { quote: "Clear requirements from the start, no surprises. I'd recommend JCM to anyone looking in Massachusetts.", name: "Ashley T.", place: "Springfield, MA" },
];

function Home() {
  const stats = useQuery({ queryKey: ["home-stats"], queryFn: fetchHomeStats });
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">
        <section className="bg-gradient-beige">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-2 lg:px-8">
            <div>
              <p className="eyebrow text-muted-foreground">Massachusetts</p>
              <h1 className="mt-4 text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">
                Find your next home in <em className="text-copper">Massachusetts</em>
              </h1>
              <p className="mt-6 max-w-xl text-lg text-muted-foreground">
                Thoughtfully curated apartments, responsive support, and a renting experience that actually feels human. Browse our available listings and find the place that fits.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild variant="hero" size="xl">
                  <Link to="/apartments">Browse apartments <i className="bi bi-arrow-right" /></Link>
                </Button>
                <Button asChild variant="heroOutline" size="xl">
                  <Link to="/register">Create an account</Link>
                </Button>
              </div>
              <dl className="mt-12 grid max-w-md grid-cols-3 gap-6">
                {[
                  { label: "Active listings", value: stats.data?.listings },
                  { label: "Categories", value: stats.data?.categories },
                  { label: "Response time", value: "24h" },
                ].map((s) => (
                  <div key={s.label}>
                    <dt className="text-xs text-muted-foreground">{s.label}</dt>
                    <dd className="mt-1 text-3xl font-bold tracking-tight">
                      {s.value === undefined ? <Skeleton className="h-8 w-12 bg-primary/10" /> : s.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="flex aspect-[4/5] items-center justify-center rounded-lg bg-border text-muted-foreground sm:aspect-[4/3] lg:aspect-[4/5]">
              Hero image
            </div>
          </div>
        </section>

        <HowItWorks />

        <section className="bg-surface">
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
            <p className="eyebrow text-copper">Why us</p>
            <h2 className="mt-3 text-3xl sm:text-4xl">Why JCM Realty Group</h2>
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {reasons.map((r) => (
                <div key={r.title} className="rounded-lg border border-border bg-background p-6">
                  <i className={`bi ${r.icon} text-2xl text-brand-blue`} />
                  <h3 className="mt-4 text-lg">{r.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{r.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <p className="eyebrow text-copper">Testimonials</p>
          <h2 className="mt-3 text-3xl sm:text-4xl">What our residents say</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {testimonials.map((t) => (
              <figure key={t.name} className="flex flex-col rounded-lg border border-border p-6">
                <div className="flex gap-1 text-copper">
                  {Array.from({ length: 5 }).map((_, i) => <i key={i} className="bi bi-star-fill" />)}
                </div>
                <blockquote className="mt-4 flex-1 italic">"{t.quote}"</blockquote>
                <figcaption className="mt-6 flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">{t.name[0]}</span>
                  <span>
                    <span className="block text-sm font-semibold">{t.name}</span>
                    <span className="block text-xs text-muted-foreground">{t.place}</span>
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className="bg-primary text-primary-foreground">
          <div className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6">
            <h2 className="text-3xl sm:text-5xl">Ready to find your next home?</h2>
            <p className="mx-auto mt-4 max-w-xl text-primary-foreground/70">
              Browse our available apartments across Massachusetts and take the first step today.
            </p>
            <Button asChild variant="inverse" size="xl" className="mt-8">
              <Link to="/apartments">Browse apartments <i className="bi bi-arrow-right" /></Link>
            </Button>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const scrollTo = (i: number) => {
    const el = ref.current;
    const card = el?.children[i] as HTMLElement | undefined;
    if (el && card) el.scrollTo({ left: card.offsetLeft - el.offsetLeft, behavior: "smooth" });
  };
  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    const w = (el.children[0] as HTMLElement | undefined)?.offsetWidth ?? 1;
    setActive(Math.min(steps.length - 1, Math.round(el.scrollLeft / w)));
  };
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-copper">How it works</p>
          <h2 className="mt-3 text-3xl sm:text-4xl">Four steps to your new home</h2>
        </div>
        <div className="flex gap-2">
          {[-1, 1].map((d) => (
            <button
              key={d}
              aria-label={d < 0 ? "Previous" : "Next"}
              onClick={() => scrollTo(Math.max(0, Math.min(steps.length - 1, active + d)))}
              className="flex h-10 w-10 items-center justify-center rounded-md border border-border hover:bg-surface"
            >
              <i className={`bi ${d < 0 ? "bi-chevron-left" : "bi-chevron-right"}`} />
            </button>
          ))}
        </div>
      </div>
      <div ref={ref} onScroll={onScroll} className="no-scrollbar mt-10 flex snap-x snap-mandatory gap-6 overflow-x-auto">
        {steps.map((s) => (
          <article key={s.n} className="flex w-[85%] shrink-0 snap-start flex-col rounded-lg border border-border p-6 sm:w-[45%] lg:w-[31%]">
            <div className="flex items-center justify-between">
              <i className={`bi ${s.icon} text-2xl text-brand-blue`} />
              <span className="text-sm font-semibold text-muted-foreground">{s.n}</span>
            </div>
            <h3 className="mt-6 text-xl">{s.title}</h3>
            <p className="mt-2 flex-1 text-sm text-muted-foreground">{s.text}</p>
            <Link to={s.to} className="mt-6 inline-flex items-center gap-2 text-sm font-semibold hover:text-brand-blue">
              {s.cta} <i className="bi bi-arrow-right" />
            </Link>
          </article>
        ))}
      </div>
      <div className="mt-6 flex justify-center gap-2">
        {steps.map((s, i) => (
          <button
            key={s.n}
            aria-label={`Go to step ${s.n}`}
            onClick={() => scrollTo(i)}
            className={`h-2 rounded-full transition-all ${i === active ? "w-6 bg-primary" : "w-2 bg-border"}`}
          />
        ))}
      </div>
    </section>
  );
}
