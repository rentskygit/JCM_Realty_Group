import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Check, Car, Snowflake, Flame, WashingMachine, Pencil } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ApartmentGallery } from "@/components/site/ApartmentGallery";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { getApartment, getAdminPropertyNotes } from "@/lib/apartment-detail.functions";
import { formatAvailable, formatMoney, sortImages } from "@/lib/apartment-detail";
import { ScheduleShowingButton } from "@/components/showings/ScheduleShowingButton";
import { resolveImageUrl } from "@/lib/properties";
import { trackPropertyView } from "@/lib/property-views.functions";

const apartmentQuery = (slug: string) =>
  queryOptions({
    queryKey: ["apartment-detail", slug],
    queryFn: async () => {
      const property = await getApartment({ data: { slug } });
      if (!property) throw notFound();
      return property;
    },
  });

function DetailShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

function MissingProperty() {
  return (
    <DetailShell>
      <div className="py-20 text-center">
        <h1 className="text-3xl">Property not found</h1>
        <Button asChild variant="link" className="mt-4">
          <Link to="/apartments">
            <ArrowLeft />
            Back to apartments
          </Link>
        </Button>
      </div>
    </DetailShell>
  );
}

function LoadingDetail() {
  return (
    <DetailShell>
      <Skeleton className="mb-8 h-5 w-40" />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="mt-3 h-5 w-1/2" />
          <Skeleton className="mt-8 aspect-[4/3] w-full" />
          <div className="mt-5 grid grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        </div>
        <Skeleton className="h-96 w-full" />
      </div>
    </DetailShell>
  );
}

export const Route = createFileRoute("/apartments/$slug")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(apartmentQuery(params.slug)),
  pendingComponent: LoadingDetail,
  notFoundComponent: MissingProperty,
  errorComponent: function DetailError({ reset }) {
    const router = useRouter();
    return (
      <DetailShell>
        <div className="py-20 text-center">
          <h1 className="text-2xl">Couldn't load this apartment</h1>
          <div className="mt-6 flex justify-center gap-3">
            <Button
              onClick={async () => {
                await router.invalidate();
                reset();
              }}
            >
              Try again
            </Button>
            <Button asChild variant="outline">
              <Link to="/apartments">Back to apartments</Link>
            </Button>
          </div>
        </div>
      </DetailShell>
    );
  },
  head: ({ loaderData }) => {
    const title = loaderData
      ? `${loaderData.address} · ${loaderData.unit_type} — JCM Realty Group`
      : "Apartment unavailable — JCM Realty Group";
    const description = loaderData
      ? `Explore ${loaderData.address} in ${loaderData.city || "Massachusetts"}. View photos, rental details, amenities, and pet policies from JCM Realty Group.`
      : "Apartment rental information from JCM Realty Group.";
    const image = resolveImageUrl(
      sortImages(loaderData?.images ?? [])[0]?.image_path,
      "property-media",
    );
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(image?.startsWith("https://")
          ? [
              { property: "og:image", content: image },
              { name: "twitter:image", content: image },
            ]
          : []),
        ...(!loaderData ? [{ name: "robots", content: "noindex" }] : []),
      ],
    };
  },
  component: ApartmentDetail,
});

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-border py-7 last:border-0">
      <h2 className="mb-4 text-xl">{title}</h2>
      {children}
    </section>
  );
}

function ApartmentDetail() {
  const { slug } = Route.useParams();
  const { data: property } = useSuspenseQuery(apartmentQuery(slug));
  const { user, loading, hasModule } = useAuth();
  const readNotes = useServerFn(getAdminPropertyNotes);
  const track = useServerFn(trackPropertyView);
  // Cuenta la visita una vez por propiedad cada 30 minutos (el servidor también lo controla).
  useEffect(() => {
    if (loading) return;
    const key = `jcm.viewed.${property.id}`;
    try {
      const last = Number(sessionStorage.getItem(key) ?? 0);
      if (Date.now() - last < 30 * 60 * 1000) return;
      sessionStorage.setItem(key, String(Date.now()));
    } catch {
      /* Sin almacenamiento: el servidor evita contar visitas repetidas. */
    }
    void track({ data: { propertyId: property.id } }).catch(() => undefined);
  }, [property.id, loading, track]);
  const isAdmin = Boolean(user) && hasModule("properties");
  const notes = useQuery({
    queryKey: ["admin-property-notes", property.id, user?.id],
    queryFn: () => readNotes({ data: { id: property.id } }),
    enabled: isAdmin,
  });
  const images = sortImages(property.images).flatMap((image) => {
    const url = resolveImageUrl(image.image_path, "property-media");
    return url ? [{ id: image.id, url }] : [];
  });
  const features = [
    { label: "Parking", option: property.parking_type, Icon: Car },
    { label: "Cooling", option: property.cooling_system, Icon: Snowflake },
    { label: "Heating", option: property.heating_system, Icon: Flame },
    { label: "Laundry", option: property.laundry, Icon: WashingMachine },
  ].filter((feature) => feature.option);
  const amenities = property.amenities.flatMap((item) => (item.option ? [item.option] : []));
  const utilities = property.utilities.flatMap((item) => (item.option ? [item.option] : []));
  const facts = [
    { label: "Deposit", value: property.deposit == null ? null : formatMoney(property.deposit) },
    { label: "Lease term", value: property.lease_term?.name },
    { label: "Available date", value: formatAvailable(property.available_date) },
    { label: "Unit type", value: property.unit_type },
  ];
  return (
    <DetailShell>
      <Button asChild variant="link" className="mb-7 h-auto p-0 text-muted-foreground">
        <Link to="/apartments">
          <ArrowLeft />
          Back to apartments
        </Link>
      </Button>
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-12">
        <div className="min-w-0">
          <h1 className="break-words text-4xl leading-tight">
            {property.address} · {property.unit_type}
          </h1>
          <p className="mt-3 text-muted-foreground">
            {[property.city, property.state, property.zip_code].filter(Boolean).join(", ")}
          </p>
          <div className="mt-7">
            <ApartmentGallery key={property.id} images={images} address={property.address} />
          </div>
          <dl className="grid grid-cols-2 gap-6 border-b border-border py-7 sm:grid-cols-4">
            {[
              { label: "Bedrooms", value: property.category?.name },
              { label: "Bathrooms", value: property.bathrooms },
              { label: "Square feet", value: property.square_feet?.toLocaleString("en-US") },
              { label: "Available", value: formatAvailable(property.available_date) },
            ].map((fact) => (
              <div key={fact.label}>
                <dt className="text-xs uppercase text-muted-foreground">{fact.label}</dt>
                <dd className="mt-2 font-bold">{fact.value || "—"}</dd>
              </div>
            ))}
          </dl>
          {property.description && (
            <Section title="About this apartment">
              <p className="whitespace-pre-line leading-relaxed text-muted-foreground">
                {property.description}
              </p>
            </Section>
          )}
          {(features.length > 0 || amenities.length > 0) && (
            <Section title="Amenities & Features">
              <ul className="grid gap-4 sm:grid-cols-2">
                {features.map(({ label, option, Icon }) => (
                  <li key={label} className="flex items-start gap-3">
                    <Icon className="mt-0.5 size-5 shrink-0 text-brand-blue" />
                    <span>
                      <span className="block text-xs text-muted-foreground">{label}</span>
                      {option?.name}
                    </span>
                  </li>
                ))}
                {amenities.map((option) => (
                  <li key={option.id} className="flex items-center gap-3">
                    <Check className="size-5 shrink-0 text-brand-blue" />
                    {option.name}
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {utilities.length > 0 && (
            <Section title="Utilities Included">
              <ul className="grid gap-3 sm:grid-cols-2">
                {utilities.map((option) => (
                  <li key={option.id} className="flex items-center gap-3">
                    <Check className="size-5 shrink-0 text-brand-blue" />
                    {option.name}
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <Section title="Pet Policy">
            <ul className="space-y-2 text-muted-foreground">
              {!property.pet_friendly ? (
                <li>No pets allowed.</li>
              ) : (
                <>
                  {property.allow_cats && <li>Cats allowed</li>}
                  {property.allow_small_dogs && (
                    <li>
                      Small dogs allowed
                      {property.small_dog_max_weight
                        ? ` (up to ${property.small_dog_max_weight} lbs)`
                        : ""}
                    </li>
                  )}
                  {property.allow_large_dogs && <li>Large dogs allowed</li>}
                  {property.max_pets != null && <li>Maximum pets: {property.max_pets}</li>}
                </>
              )}
            </ul>
          </Section>
          {property.restrictions && (
            <section className="mt-5 rounded-lg border border-warning-border bg-warning p-4 text-warning-foreground">
              <h2 className="text-base">Restrictions</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">
                {property.restrictions}
              </p>
            </section>
          )}
        </div>
        <aside className="min-w-0 lg:sticky lg:top-24">
          <div className="rounded-lg border border-border bg-card p-6">
            <p>
              {property.rent != null && property.rent > 0 ? (
                <>
                  <span className="text-3xl font-bold">{formatMoney(property.rent)}</span>
                  <span className="ml-2 text-muted-foreground">/month</span>
                </>
              ) : (
                <span className="text-2xl font-bold">Contact for pricing</span>
              )}
            </p>
            <ScheduleShowingButton property={property} />
            <dl className="mt-5 divide-y divide-border">
              {facts
                .filter((fact) => fact.value != null)
                .map((fact) => (
                  <div key={fact.label} className="flex justify-between gap-4 py-3 text-sm">
                    <dt className="text-muted-foreground">{fact.label}</dt>
                    <dd className="text-right font-medium">{fact.value}</dd>
                  </div>
                ))}
            </dl>
            {isAdmin && (
              <Button asChild variant="outline" className="mt-4 w-full">
                <Link to="/admin/properties/$id/edit" params={{ id: property.id }}>
                  <Pencil />
                  Edit property
                </Link>
              </Button>
            )}
          </div>
          {isAdmin && notes.data?.internal_restrictions && (
            <div className="mt-4 rounded-lg border border-destructive/25 bg-destructive/5 p-4 text-destructive">
              <h2 className="text-sm">Internal restrictions</h2>
              <p className="mt-2 whitespace-pre-line text-sm">{notes.data.internal_restrictions}</p>
            </div>
          )}
          {isAdmin && notes.error && (
            <p role="alert" className="mt-4 text-sm text-destructive">
              Couldn't load internal notes.
            </p>
          )}
        </aside>
      </div>
    </DetailShell>
  );
}
