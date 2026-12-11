import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import PhoneInput from "react-phone-number-input";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { phoneDigits } from "@/lib/company-form";
import {
  JCM_PARTNER_EMAIL,
  PARTNER_TYPES,
  partnerInquiryErrors,
  type PartnerInquiry,
} from "@/lib/partners";
import { submitPartnerInquiry } from "@/lib/partners.functions";

const TITLE = "Partner with JCM Realty Group — List your properties";
const DESCRIPTION =
  "Property owners, property managers and brokerages: publish your Massachusetts rentals with JCM. We handle every client, from the first question to the approved application.";

export const Route = createFileRoute("/partners")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PartnersPage,
});

const steps = [
  {
    n: "01",
    icon: "bi-send",
    title: "Request access",
    text: "Tell us about your company and your properties with the form on this page.",
  },
  {
    n: "02",
    icon: "bi-person-badge",
    title: "We set up your company",
    text: "JCM creates your company on the platform and gives the owner an account to sign in.",
  },
  {
    n: "03",
    icon: "bi-house-add",
    title: "Publish your properties",
    text: "Add photos, rent, requirements and availability. Your listings appear on jcmrealtygroup.com.",
  },
  {
    n: "04",
    icon: "bi-check2-circle",
    title: "Approve the right applicant",
    text: "JCM sends you the applications it reviewed. You see everything and make the final decision.",
  },
] as const;

const jcmDoes = [
  {
    icon: "bi-megaphone",
    title: "Listing exposure",
    text: "Your properties are shown to renters searching on our website.",
  },
  {
    icon: "bi-chat-dots",
    title: "Every client conversation",
    text: "Our team answers questions and follows up with each interested renter.",
  },
  {
    icon: "bi-clipboard-check",
    title: "Qualification",
    text: "Renters answer our qualification so only good matches move forward.",
  },
  {
    icon: "bi-calendar-check",
    title: "Showings",
    text: "We schedule and coordinate the visits to your properties.",
  },
  {
    icon: "bi-file-earmark-text",
    title: "Applications & documents",
    text: "We collect the application and supporting documents and review them before sending them to you.",
  },
  {
    icon: "bi-diagram-3",
    title: "Full traceability",
    text: "Every step with every client is recorded, so you always know where things stand.",
  },
];

const youControl = [
  {
    icon: "bi-buildings",
    title: "Your listings",
    text: "Publish and update your own properties whenever you need.",
  },
  {
    icon: "bi-person-check",
    title: "The final decision",
    text: "Approve or reject each applicant JCM sends you, with the full application and documents.",
  },
  {
    icon: "bi-graph-up",
    title: "Your activity dashboard",
    text: "Views, showings, interested clients, applications and decisions for your properties.",
  },
  {
    icon: "bi-shield-lock",
    title: "Private data",
    text: "Your company only sees its own properties, and no other company can see yours.",
  },
];

const faqs = [
  {
    q: "Who can partner with JCM?",
    a: "Property owners, property managers and brokerages with rental properties who want JCM's team to handle the client side of renting.",
  },
  {
    q: "Do I have to talk with every renter?",
    a: "No. JCM's team works every client: questions, qualification, showings and applications. You receive the applications we reviewed and decide.",
  },
  {
    q: "What do I see before approving someone?",
    a: "The complete rental application, the applicant's documents and JCM's notes. You approve or reject from your owner portal.",
  },
  {
    q: "Is my information private?",
    a: "Yes. Each company only has access to its own properties, applications and activity.",
  },
  {
    q: "How much does it cost?",
    a: "It depends on your portfolio and the services you need. Send us your request and our team will contact you with the details.",
  },
  {
    q: "Do I need technical knowledge?",
    a: "No. Publishing a property is a simple form, and our team can help you set up your first listings.",
  },
];

function PartnersPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">
        <section className="bg-gradient-beige">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24 lg:px-8">
            <p className="eyebrow text-muted-foreground">For owners & property managers</p>
            <h1 className="mt-4 max-w-3xl text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">
              You publish. <em className="text-copper">We handle every client.</em>
            </h1>
            <p className="mt-6 max-w-2xl text-lg text-muted-foreground">
              List your Massachusetts rentals with JCM Realty Group. Our team takes care of every
              renter, from the first question to a reviewed application, and you make the final
              decision.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="hero" size="xl">
                <a href="#request">
                  Request partnership <i className="bi bi-arrow-right" />
                </a>
              </Button>
              <Button asChild variant="heroOutline" size="xl">
                <a href="#how-it-works">See how it works</a>
              </Button>
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="mx-auto max-w-7xl scroll-mt-20 px-4 py-20 sm:px-6 lg:px-8"
        >
          <p className="eyebrow text-copper">How it works</p>
          <h2 className="mt-3 text-3xl sm:text-4xl">From request to approved renter</h2>
          <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s) => (
              <li key={s.n} className="flex flex-col rounded-lg border border-border p-6">
                <div className="flex items-center justify-between">
                  <i className={`bi ${s.icon} text-2xl text-brand-blue`} aria-hidden="true" />
                  <span className="text-sm font-semibold text-muted-foreground">{s.n}</span>
                </div>
                <h3 className="mt-6 text-xl">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-surface">
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
            <p className="eyebrow text-copper">What JCM does</p>
            <h2 className="mt-3 text-3xl sm:text-4xl">We work every client for you</h2>
            <FeatureGrid items={jcmDoes} columns="lg:grid-cols-3" />
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <p className="eyebrow text-copper">What you control</p>
          <h2 className="mt-3 text-3xl sm:text-4xl">Your owner portal</h2>
          <p className="mt-4 max-w-2xl text-muted-foreground">
            Sign in to manage your listings, review applicants and follow everything that happens
            with your properties.
          </p>
          <FeatureGrid items={youControl} columns="lg:grid-cols-4" />
        </section>

        <section className="bg-surface">
          <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6 lg:px-8">
            <p className="eyebrow text-copper">FAQ</p>
            <h2 className="mt-3 text-3xl sm:text-4xl">Common questions</h2>
            <Accordion type="single" collapsible className="mt-8">
              {faqs.map((f, i) => (
                <AccordionItem key={f.q} value={`faq-${i}`}>
                  <AccordionTrigger className="text-left text-base">{f.q}</AccordionTrigger>
                  <AccordionContent className="text-muted-foreground">{f.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>

        <section
          id="request"
          className="mx-auto grid max-w-7xl scroll-mt-20 gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.4fr] lg:px-8"
        >
          <div>
            <p className="eyebrow text-copper">Get started</p>
            <h2 className="mt-3 text-3xl sm:text-4xl">Request a partnership</h2>
            <p className="mt-4 text-muted-foreground">
              Fill out the form and our team will contact you to set up your company. Prefer email?
              Write to us any time.
            </p>
            <a
              href={`mailto:${JCM_PARTNER_EMAIL}?subject=${encodeURIComponent("Partnership with JCM Realty Group")}`}
              className="mt-6 inline-flex items-center gap-3 rounded-lg border border-border p-4 hover:bg-surface"
            >
              <i className="bi bi-envelope text-2xl text-brand-blue" aria-hidden="true" />
              <span>
                <span className="block text-xs text-muted-foreground">Email</span>
                <span className="font-semibold">{JCM_PARTNER_EMAIL}</span>
              </span>
            </a>
          </div>
          <RequestForm />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function FeatureGrid({
  items,
  columns,
}: {
  items: readonly { icon: string; title: string; text: string }[];
  columns: string;
}) {
  return (
    <div className={`mt-10 grid gap-6 sm:grid-cols-2 ${columns}`}>
      {items.map((r) => (
        <div key={r.title} className="rounded-lg border border-border bg-background p-6">
          <i className={`bi ${r.icon} text-2xl text-brand-blue`} aria-hidden="true" />
          <h3 className="mt-4 text-lg">{r.title}</h3>
          <p className="mt-2 text-sm text-muted-foreground">{r.text}</p>
        </div>
      ))}
    </div>
  );
}

const EMPTY: PartnerInquiry = {
  company_name: "",
  contact_name: "",
  email: "",
  phone: "",
  company_type: "owner",
  units: "",
  cities: "",
  message: "",
  website: "",
};

function RequestForm() {
  const submit = useServerFn(submitPartnerInquiry);
  const [form, setForm] = useState<PartnerInquiry>(EMPTY);
  const [touched, setTouched] = useState<Partial<Record<keyof PartnerInquiry, boolean>>>({});
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const errors = useMemo(() => partnerInquiryErrors(form), [form]);
  const show = (k: keyof PartnerInquiry) => (tried || touched[k] ? errors[k] : undefined);
  const set = <K extends keyof PartnerInquiry>(k: K, v: PartnerInquiry[K]) =>
    setForm((f) => ({ ...f, [k]: v }));
  const blur = (k: keyof PartnerInquiry) => () => setTouched((t) => ({ ...t, [k]: true }));

  async function onSubmit() {
    setTried(true);
    if (Object.keys(errors).length) {
      toast.error("Check the highlighted fields.");
      return;
    }
    setSending(true);
    try {
      await submit({ data: form });
      setSent(true);
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "We couldn't send your request. Please try again.",
      );
    } finally {
      setSending(false);
    }
  }

  if (sent)
    return (
      <div role="status" className="rounded-lg border border-border bg-surface p-8">
        <i className="bi bi-check-circle text-3xl text-success" aria-hidden="true" />
        <h3 className="mt-4 text-2xl">Thank you, we received your request</h3>
        <p className="mt-2 text-muted-foreground">
          Our team will contact you at <strong>{form.email}</strong> to set up your company. If you
          have questions, write to {JCM_PARTNER_EMAIL}.
        </p>
      </div>
    );

  const field = (
    k: "company_name" | "contact_name" | "email" | "cities" | "units",
    label: string,
    props: ComponentProps<typeof Input> = {},
  ) => (
    <Field id={`partner-${k}`} label={label} error={show(k)}>
      <Input
        id={`partner-${k}`}
        className="h-11"
        value={form[k]}
        aria-invalid={Boolean(show(k))}
        aria-describedby={show(k) ? `partner-${k}-error` : undefined}
        onChange={(e) => set(k, e.target.value)}
        onBlur={blur(k)}
        {...props}
      />
    </Field>
  );

  return (
    <form
      noValidate
      className="grid gap-4 rounded-lg border border-border p-6 sm:grid-cols-2 sm:p-8"
      onSubmit={(e) => {
        e.preventDefault();
        void onSubmit();
      }}
    >
      {field("company_name", "Company name", { autoComplete: "organization", maxLength: 200 })}
      {field("contact_name", "Your name", { autoComplete: "name", maxLength: 120 })}
      {field("email", "Email", { type: "email", autoComplete: "email", maxLength: 254 })}
      <Field id="partner-phone" label="Phone" error={show("phone")}>
        <PhoneInput
          id="partner-phone"
          defaultCountry="US"
          international={false}
          value={form.phone || undefined}
          aria-invalid={Boolean(show("phone"))}
          onChange={(v) => {
            // Máximo 10 dígitos sin el indicativo del país
            if (v && phoneDigits(v) > 10) return;
            set("phone", v ?? "");
          }}
          onBlur={blur("phone")}
        />
      </Field>
      <Field id="partner-type" label="I am a…" error={show("company_type")}>
        <Select
          value={form.company_type}
          onValueChange={(v) => set("company_type", v as PartnerInquiry["company_type"])}
        >
          <SelectTrigger id="partner-type" className="h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(PARTNER_TYPES).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {field("units", "Number of units (optional)", { inputMode: "numeric", maxLength: 6 })}
      <div className="sm:col-span-2">
        {field("cities", "Cities where your properties are (optional)", { maxLength: 300 })}
      </div>
      <div className="sm:col-span-2">
        <Field id="partner-message" label="Message (optional)" error={show("message")}>
          <Textarea
            id="partner-message"
            rows={4}
            maxLength={2000}
            value={form.message}
            aria-invalid={Boolean(show("message"))}
            onChange={(e) => set("message", e.target.value)}
            onBlur={blur("message")}
          />
        </Field>
      </div>
      {/* Campo trampa para bots (oculto para las personas) */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="partner-website">Website</label>
        <input
          id="partner-website"
          tabIndex={-1}
          autoComplete="off"
          value={form.website ?? ""}
          onChange={(e) => set("website", e.target.value)}
        />
      </div>
      <div className="sm:col-span-2">
        <Button
          type="submit"
          variant="hero"
          size="xl"
          className="w-full sm:w-auto"
          disabled={sending}
        >
          {sending ? "Sending…" : "Send request"} {!sending && <i className="bi bi-arrow-right" />}
        </Button>
        <p className="mt-3 text-xs text-muted-foreground">
          We only use this information to contact you about working with JCM Realty Group.
        </p>
      </div>
    </form>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
