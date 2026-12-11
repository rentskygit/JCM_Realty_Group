import { createServerFn } from "@tanstack/react-start";
import { notFound } from "@tanstack/react-router";
import { z } from "zod";
import { requirePropertyAdmin } from "@/lib/admin.functions";
import {
  propertyFormSchema,
  propertyPayload,
  validatePropertyOptions,
  type PropertyFormValues,
} from "@/lib/property-form";
import type { PropertyImage } from "@/lib/property-images";

export const getPropertyForm = createServerFn({ method: "POST" })
  .middleware([requirePropertyAdmin])
  .inputValidator((input: { id: string | null }) =>
    z.object({ id: z.string().uuid().nullable() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { companyScope, assertPropertyInScope, categoryCompany, isOperatorCompany } = await import(
      "@/lib/company-scope.server"
    );
    const scope = await companyScope(context.userId);
    // Editing: the property's company. Creating: the caller's company (Super Admin in
    // "All companies" picks one in the form).
    const companyId = data.id ? await assertPropertyInScope(scope, data.id) : scope.companyId;
    let categoryQuery = context.supabase
      .from("property_categories")
      .select("id,name,is_active,company_id")
      .order("sort_order");
    // Categorías únicas para todas las compañías (las define JCM).
    const categoriesOf = await categoryCompany(companyId);
    if (categoriesOf) categoryQuery = categoryQuery.eq("company_id", categoriesOf);
    const companies =
      !companyId && scope.platform
        ? ((await context.supabase.from("companies").select("id,name").order("name")).data ?? [])
        : [];
    const [categories, options] = await Promise.all([
      categoryQuery,
      context.supabase
        .from("property_options")
        .select("id,name,group_name,is_active")
        .order("sort_order"),
    ]);
    if (categories.error || options.error) throw new Error("Couldn't load property options.");
    let initial: PropertyFormValues | null = null;
    let images: PropertyImage[] = [];
    if (data.id) {
      const photos = await context.supabase
        .from("property_images")
        .select("id,image_path,is_primary,sort_order")
        .eq("property_id", data.id)
        .order("sort_order")
        .order("id");
      if (photos.error) throw new Error("Couldn't load property images.");
      images = photos.data;
      const result = await context.supabase
        .from("properties")
        .select(
          "category_id,address,city,state,zip_code,unit_type,slug,bathrooms,square_feet,virtual_tour_url,rent,deposit,available_date,lease_term_id,parking_type_id,parking_spot,cooling_system_id,heating_system_id,laundry_id,pet_friendly,max_pets,allow_cats,allow_small_dogs,small_dog_max_weight,allow_large_dogs,income_to_rent_ratio,allow_eviction_older_than_5_years,description,restrictions,status,amenities:property_amenities(option_id),utilities:property_utilities(option_id)",
        )
        .eq("id", data.id)
        .maybeSingle();
      if (result.error) throw new Error("Couldn't load the property.");
      if (!result.data) throw notFound();
      // Only the private note needs elevated column access, after the role middleware.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const notes = await supabaseAdmin
        .from("properties")
        .select("internal_restrictions")
        .eq("id", data.id)
        .single();
      if (notes.error) throw new Error("Couldn't load internal restrictions.");
      const p = result.data;
      initial = {
        category_id: p.category_id ?? "",
        address: p.address,
        city: p.city ?? "",
        state: p.state ?? "MA",
        zip_code: p.zip_code,
        unit_type: p.unit_type,
        slug: p.slug,
        bathrooms: p.bathrooms ?? "",
        square_feet: p.square_feet ?? 0,
        virtual_tour_url: p.virtual_tour_url ?? "",
        rent: p.rent ?? 0,
        deposit: p.deposit ?? 0,
        available_date: p.available_date ?? "",
        lease_term_id: p.lease_term_id ?? "",
        parking_type_id: p.parking_type_id ?? "",
        parking_spot: p.parking_spot ?? "",
        cooling_system_id: p.cooling_system_id ?? "",
        heating_system_id: p.heating_system_id ?? "",
        laundry_id: p.laundry_id ?? "",
        amenities: p.amenities.map((row) => row.option_id),
        utilities: p.utilities.map((row) => row.option_id),
        pet_friendly: p.pet_friendly ?? false,
        max_pets: p.max_pets ?? 0,
        allow_cats: p.allow_cats ?? false,
        allow_small_dogs: p.allow_small_dogs ?? false,
        small_dog_max_weight: p.small_dog_max_weight ?? 0,
        allow_large_dogs: p.allow_large_dogs ?? false,
        income_to_rent_ratio: p.income_to_rent_ratio ?? 3,
        allow_eviction_older_than_5_years: p.allow_eviction_older_than_5_years ?? false,
        description: p.description ?? "",
        restrictions: p.restrictions ?? "",
        internal_restrictions: notes.data.internal_restrictions ?? "",
        status:
          p.status === "inactive" || p.status === "rented" || p.status === "to_edit"
            ? p.status
            : "active",
      };
    }
    // Vínculo con Airtable (solo para el personal de JCM / Super Admin).
    let airtable: { status: string | null; listingUrl: string | null; applicationUrl: string | null } | null = null;
    if (data.id && (scope.platform || (await isOperatorCompany(scope.companyId)))) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const link = await supabaseAdmin
        .from("airtable_property_links")
        .select("airtable_status,listing_url,application_url")
        .eq("property_id", data.id)
        .maybeSingle();
      if (link.data)
        airtable = {
          status: link.data.airtable_status,
          listingUrl: link.data.listing_url,
          applicationUrl: link.data.application_url,
        };
    }
    return { initial, images, categories: categories.data, options: options.data, companyId, companies, airtable };
  });

export const savePropertyForm = createServerFn({ method: "POST" })
  .middleware([requirePropertyAdmin])
  .inputValidator(
    (input: {
      id: string | null;
      values: PropertyFormValues;
      releaseRental?: boolean;
      companyId?: string | null;
    }) =>
      z
        .object({
          id: z.string().uuid().nullable(),
          values: propertyFormSchema,
          releaseRental: z.boolean().optional(),
          companyId: z.string().uuid().nullable().optional(),
        })
        .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { companyScope, assertPropertyInScope, auditPlatform, categoryCompany } = await import(
      "@/lib/company-scope.server"
    );
    const scope = await companyScope(context.userId);
    // The company never comes from the browser for staff: it is their own. Only Super Admin
    // in "All companies" chooses it, and an existing property keeps its company.
    let companyId: string;
    if (data.id) companyId = await assertPropertyInScope(scope, data.id);
    else {
      const chosen = scope.companyId ?? (scope.platform ? (data.companyId ?? null) : null);
      if (!chosen) throw new Error("Select the company that owns this property.");
      companyId = chosen;
    }
    const [categories, options] = await Promise.all([
      context.supabase
        .from("property_categories")
        .select("id")
        .eq("company_id", (await categoryCompany(companyId)) ?? companyId),
      context.supabase.from("property_options").select("id,name,group_name,is_active"),
    ]);
    if (categories.error || options.error)
      throw new Error("Couldn't verify property options. Please try again.");
    validatePropertyOptions(data.values, categories.data, options.data);
    const prepared = propertyPayload(data.values);
    // Restricted RPC keeps the property and both relation sets in one transaction.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const args = {
      p_payload: { ...prepared.payload, company_id: companyId },
      p_amenities: prepared.amenities,
      p_utilities: prepared.utilities,
    };
    const previous = data.id
      ? (
          await supabaseAdmin
            .from("properties")
            .select("address,city,state,zip_code,latitude,status")
            .eq("id", data.id)
            .maybeSingle()
        ).data
      : null;
    // Si la propiedad estaba rentada y se le cambia el estado, primero hay que deshacer la renta
    // (el cliente vuelve a su estado anterior; el historial se conserva).
    if (data.id && previous?.status === "rented" && data.values.status !== "rented") {
      const rental = await supabaseAdmin
        .from("client_pipeline")
        .select("client_id")
        .eq("company_id", companyId)
        .eq("rented_property_id", data.id)
        .eq("status", "rented")
        .maybeSingle();
      if (rental.data) {
        if (!data.releaseRental) throw new Error("RENTAL_LINKED");
        const released = await supabaseAdmin.rpc("release_property_rental", {
          p_actor: context.userId,
          p_property_id: data.id,
          p_new_status: data.values.status,
        });
        if (released.error) throw new Error(released.error.message);
      }
    }
    const result = data.id
      ? await supabaseAdmin.rpc("save_property_form", { ...args, p_id: data.id })
      : await supabaseAdmin.rpc("create_property_form", args);
    if (result.error) {
      if (result.error.code === "23505")
        throw new Error("This property URL is already in use. Edit the slug and try again.");
      throw new Error(
        "Couldn't save the property. Your changes have not been saved; please try again.",
      );
    }
    // Ubica la propiedad en el mapa si es nueva, cambió la dirección o aún no tiene coordenadas.
    const v = data.values;
    const moved =
      !previous ||
      previous.latitude === null ||
      previous.address !== v.address ||
      (previous.city ?? "") !== v.city ||
      (previous.state ?? "") !== v.state ||
      previous.zip_code !== v.zip_code;
    if (moved && typeof result.data === "string") {
      try {
        const { geocodeProperty } = await import("@/lib/geocoding.server");
        await geocodeProperty(result.data);
      } catch {
        /* El mapa es opcional: nunca bloquea el guardado. */
      }
    }
    // Copia el cambio en Airtable de inmediato (si falla, la sincronización programada lo reintenta).
    if (typeof result.data === "string") {
      try {
        const { pushPropertyToAirtable } = await import("@/lib/airtable.server");
        await pushPropertyToAirtable(result.data);
      } catch (error) {
        console.error("[airtable] push on save failed:", error instanceof Error ? error.message : error);
      }
    }
    await auditPlatform(
      scope,
      context.userId,
      companyId,
      data.id ? "property.update" : "property.create",
      "property",
      typeof result.data === "string" ? result.data : data.id,
      { address: v.address, status: v.status },
    );
    return { id: result.data, companyId };
  });
