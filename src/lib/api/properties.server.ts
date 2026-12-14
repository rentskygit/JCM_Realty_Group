// API: propiedades, fotos, categorías y opciones. Mismas reglas que el formulario del panel.
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { storageObjectPath } from "@/lib/admin-properties";
import {
  propertyDefaults,
  propertyFormSchema,
  propertyPayload,
  validatePropertyOptions,
  type PropertyFormValues,
} from "@/lib/property-form";
import {
  IMAGE_TYPES,
  MAX_PROPERTY_IMAGES,
  imageExtension,
  imageFileSchema,
  imageSignatureMatches,
  propertyMediaPath,
} from "@/lib/property-images";
import {
  ApiError,
  badRequest,
  dbError,
  mediaUrl,
  notFound,
  pageParams,
  paged,
  uuid,
  type ApiContext,
} from "./core.server";

const STATUSES = ["active", "inactive", "rented", "to_edit"] as const;
const listColumns =
  "id,slug,address,city,state,zip_code,unit_type,category_id,rent,deposit,bathrooms,square_feet,available_date,status,views_count,created_at,category:property_categories(name),images:property_images(id,image_path,is_primary,sort_order)";

type ImageRow = {
  id: string;
  image_path: string;
  is_primary: boolean | null;
  sort_order: number | null;
};
function images(rows: ImageRow[] | null | undefined) {
  return [...(rows ?? [])]
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map((i) => ({
      id: i.id,
      url: mediaUrl(i.image_path),
      isCover: Boolean(i.is_primary),
      order: i.sort_order ?? 0,
    }));
}
type ListRow = {
  id: string;
  slug: string;
  address: string;
  city: string | null;
  state: string | null;
  zip_code: string;
  unit_type: string;
  category_id: string | null;
  rent: number | null;
  deposit: number | null;
  bathrooms: string | null;
  square_feet: number | null;
  available_date: string | null;
  status: string;
  views_count: number | null;
  created_at: string;
  category: { name: string } | { name: string }[] | null;
  images: ImageRow[] | null;
};
function summary(p: ListRow) {
  const category = Array.isArray(p.category) ? p.category[0] : p.category;
  const photos = images(p.images);
  return {
    id: p.id,
    slug: p.slug,
    url: `https://jcmrealtygroup.com/apartments/${p.slug}`,
    address: p.address,
    city: p.city,
    state: p.state,
    zipCode: p.zip_code,
    unitType: p.unit_type,
    categoryId: p.category_id,
    category: category?.name ?? null,
    rent: p.rent,
    deposit: p.deposit,
    bathrooms: p.bathrooms,
    squareFeet: p.square_feet,
    availableDate: p.available_date,
    status: p.status,
    views: p.views_count ?? 0,
    coverImage: (photos.find((i) => i.isCover) ?? photos[0])?.url ?? null,
    createdAt: p.created_at,
  };
}

// Propiedad de la compañía de la llave (o 404)
async function ownProperty(ctx: ApiContext, id: string) {
  uuid.parse(id);
  const r = await supabaseAdmin
    .from("properties")
    .select("id,company_id,status")
    .eq("id", id)
    .maybeSingle();
  if (r.error) throw dbError(r.error);
  if (!r.data || r.data.company_id !== ctx.companyId) throw notFound("Property");
  return r.data;
}

// Valores actuales del formulario (los mismos campos que edita el panel)
async function formValues(id: string): Promise<PropertyFormValues> {
  const r = await supabaseAdmin
    .from("properties")
    .select(
      "category_id,address,city,state,zip_code,unit_type,slug,bathrooms,square_feet,virtual_tour_url,rent,deposit,available_date,lease_term_id,parking_type_id,parking_spot,cooling_system_id,heating_system_id,laundry_id,pet_friendly,max_pets,allow_cats,allow_small_dogs,small_dog_max_weight,allow_large_dogs,income_to_rent_ratio,allow_eviction_older_than_5_years,description,restrictions,internal_restrictions,status,amenities:property_amenities(option_id),utilities:property_utilities(option_id)",
    )
    .eq("id", id)
    .single();
  if (r.error) throw dbError(r.error);
  const p = r.data;
  return {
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
    amenities: (p.amenities ?? []).map((row) => row.option_id),
    utilities: (p.utilities ?? []).map((row) => row.option_id),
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
    internal_restrictions: p.internal_restrictions ?? "",
    status: (STATUSES as readonly string[]).includes(p.status)
      ? (p.status as PropertyFormValues["status"])
      : "active",
  };
}

// Campos de la API (camelCase) ↔ campos del formulario (snake_case)
const FIELD_MAP: Record<string, keyof PropertyFormValues> = {
  categoryId: "category_id",
  address: "address",
  city: "city",
  state: "state",
  zipCode: "zip_code",
  unitType: "unit_type",
  slug: "slug",
  bathrooms: "bathrooms",
  squareFeet: "square_feet",
  virtualTourUrl: "virtual_tour_url",
  rent: "rent",
  deposit: "deposit",
  availableDate: "available_date",
  leaseTermId: "lease_term_id",
  parkingTypeId: "parking_type_id",
  parkingSpot: "parking_spot",
  coolingSystemId: "cooling_system_id",
  heatingSystemId: "heating_system_id",
  laundryId: "laundry_id",
  amenityIds: "amenities",
  utilityIds: "utilities",
  petFriendly: "pet_friendly",
  maxPets: "max_pets",
  allowCats: "allow_cats",
  allowSmallDogs: "allow_small_dogs",
  smallDogMaxWeight: "small_dog_max_weight",
  allowLargeDogs: "allow_large_dogs",
  incomeToRentRatio: "income_to_rent_ratio",
  allowEvictionOlderThan5Years: "allow_eviction_older_than_5_years",
  description: "description",
  restrictions: "restrictions",
  internalRestrictions: "internal_restrictions",
  status: "status",
};
function toApi(values: PropertyFormValues) {
  const out: Record<string, unknown> = {};
  for (const [api, form] of Object.entries(FIELD_MAP)) {
    const v = values[form];
    out[api] = v === "" ? null : v;
  }
  return out;
}
const bodySchema = z.object({ releaseRental: z.boolean().optional() }).catchall(z.unknown());
function fromApi(body: Record<string, unknown>, base: Partial<PropertyFormValues>) {
  const unknownFields = Object.keys(body).filter((k) => !(k in FIELD_MAP) && k !== "releaseRental");
  if (unknownFields.length) throw badRequest(`Unknown fields: ${unknownFields.join(", ")}.`);
  const values: Record<string, unknown> = { ...base };
  for (const [api, form] of Object.entries(FIELD_MAP))
    if (api in body)
      values[form] = body[api] === null ? (Array.isArray(base[form]) ? [] : "") : body[api];
  const parsed = propertyFormSchema.safeParse(values);
  if (parsed.success) return parsed.data;
  // Los errores se devuelven con los nombres de la API (zipCode en vez de zip_code)
  const apiName = Object.fromEntries(Object.entries(FIELD_MAP).map(([a, f]) => [f, a]));
  throw badRequest(
    "Some fields are not valid.",
    parsed.error.issues.map((i) => ({
      field: [
        apiName[String(i.path[0])] ?? String(i.path[0] ?? ""),
        ...i.path.slice(1).map(String),
      ].join("."),
      message: i.message,
    })),
  );
}

export async function listProperties(ctx: ApiContext) {
  const { page, limit, from, to } = pageParams(ctx.query);
  let q = supabaseAdmin
    .from("properties")
    .select(listColumns, { count: "exact" })
    .eq("company_id", ctx.companyId)
    .order("created_at", { ascending: false })
    .order("id");
  const status = ctx.query.get("status");
  if (status) {
    if (!(STATUSES as readonly string[]).includes(status))
      throw badRequest(`status must be one of: ${STATUSES.join(", ")}.`);
    q = q.eq("status", status);
  }
  const search = (ctx.query.get("search") ?? "")
    .replace(/[^\p{L}\p{N}\s#.-]/gu, " ")
    .trim()
    .slice(0, 100);
  if (search)
    q = q.or(`address.ilike.%${search}%,city.ilike.%${search}%,zip_code.ilike.%${search}%`);
  const r = await q.range(from, to);
  if (r.error) throw dbError(r.error);
  return paged((r.data as unknown as ListRow[]).map(summary), r.count ?? 0, page, limit);
}

export async function getProperty(ctx: ApiContext, id: string) {
  await ownProperty(ctx, id);
  const [row, values] = await Promise.all([
    supabaseAdmin.from("properties").select(listColumns).eq("id", id).single(),
    formValues(id),
  ]);
  if (row.error) throw dbError(row.error);
  const base = summary(row.data as unknown as ListRow);
  return {
    data: { ...base, ...toApi(values), images: images((row.data as unknown as ListRow).images) },
  };
}

async function checkOptions(ctx: ApiContext, values: PropertyFormValues) {
  const { categoryCompany } = await import("@/lib/company-scope.server");
  const [categories, options] = await Promise.all([
    supabaseAdmin
      .from("property_categories")
      .select("id")
      .eq("company_id", (await categoryCompany(ctx.companyId)) ?? ctx.companyId),
    supabaseAdmin.from("property_options").select("id,name,group_name,is_active"),
  ]);
  if (categories.error || options.error)
    throw new ApiError(500, "server_error", "Couldn't verify property options.");
  try {
    validatePropertyOptions(values, categories.data, options.data);
  } catch (e) {
    throw badRequest(e instanceof Error ? e.message : "Invalid options.");
  }
}

async function afterSave(id: string, moved: boolean) {
  if (moved)
    try {
      const { geocodeProperty } = await import("@/lib/geocoding.server");
      await geocodeProperty(id);
    } catch {
      /* El mapa es opcional. */
    }
  try {
    const { pushPropertyToAirtable } = await import("@/lib/airtable.server");
    await pushPropertyToAirtable(id);
  } catch (error) {
    console.error("[api] airtable push failed:", error instanceof Error ? error.message : error);
  }
}

export async function createProperty(ctx: ApiContext, body: unknown) {
  const input = bodySchema.parse(body);
  const values = fromApi(input, propertyDefaults);
  await checkOptions(ctx, values);
  const prepared = propertyPayload(values);
  const r = await supabaseAdmin.rpc("create_property_form", {
    p_payload: { ...prepared.payload, company_id: ctx.companyId },
    p_amenities: prepared.amenities,
    p_utilities: prepared.utilities,
  });
  if (r.error) {
    if (r.error.code === "23505")
      throw new ApiError(409, "conflict", "This property slug is already in use.");
    throw dbError(r.error);
  }
  const id = String(r.data);
  await afterSave(id, true);
  return { status: 201, body: await getProperty(ctx, id) };
}

export async function updateProperty(ctx: ApiContext, id: string, body: unknown) {
  await ownProperty(ctx, id);
  const input = bodySchema.parse(body);
  const before = await formValues(id);
  const values = fromApi(input, before);
  await checkOptions(ctx, values);
  // Si estaba rentada y cambia de estado, hay que confirmar que se deshace la renta.
  if (before.status === "rented" && values.status !== "rented") {
    const rental = await supabaseAdmin
      .from("client_pipeline")
      .select("client_id")
      .eq("company_id", ctx.companyId)
      .eq("rented_property_id", id)
      .eq("status", "rented")
      .maybeSingle();
    if (rental.data) {
      if (!input.releaseRental)
        throw new ApiError(
          409,
          "rental_linked",
          'This property is rented by a client. Send "releaseRental": true to change its status; the client goes back to their previous status.',
        );
      const released = await supabaseAdmin.rpc("release_property_rental", {
        p_actor: ctx.actor,
        p_property_id: id,
        p_new_status: values.status,
      });
      if (released.error) throw dbError(released.error);
    }
  }
  const prepared = propertyPayload(values);
  const r = await supabaseAdmin.rpc("save_property_form", {
    p_payload: { ...prepared.payload, company_id: ctx.companyId },
    p_amenities: prepared.amenities,
    p_utilities: prepared.utilities,
    p_id: id,
  });
  if (r.error) {
    if (r.error.code === "23505")
      throw new ApiError(409, "conflict", "This property slug is already in use.");
    throw dbError(r.error);
  }
  const moved =
    before.address !== values.address ||
    before.city !== values.city ||
    before.state !== values.state ||
    before.zip_code !== values.zip_code;
  await afterSave(id, moved);
  return getProperty(ctx, id);
}

// Borra del almacenamiento las fotos que ya no usa ninguna propiedad
async function cleanupFiles(paths: string[]) {
  const origin = process.env["SUPABASE_URL"];
  if (!origin || !paths.length) return;
  const removable = new Set(
    paths.flatMap((p) => {
      const resolved = storageObjectPath(p, origin);
      return resolved ? [resolved] : [];
    }),
  );
  if (!removable.size) return;
  for (let offset = 0; ; offset += 1000) {
    const refs = await supabaseAdmin
      .from("property_images")
      .select("image_path")
      .order("id")
      .range(offset, offset + 999);
    if (refs.error) return;
    for (const row of refs.data) {
      const p = storageObjectPath(row.image_path, origin);
      if (p) removable.delete(p);
    }
    if (refs.data.length < 1000) break;
  }
  if (removable.size) await supabaseAdmin.storage.from("property-media").remove([...removable]);
}

export async function deleteProperty(ctx: ApiContext, id: string) {
  await ownProperty(ctx, id);
  const photos = await supabaseAdmin
    .from("property_images")
    .select("image_path")
    .eq("property_id", id);
  if (photos.error) throw dbError(photos.error);
  const r = await supabaseAdmin
    .from("properties")
    .delete()
    .eq("id", id)
    .eq("company_id", ctx.companyId)
    .select("id")
    .maybeSingle();
  if (r.error) {
    if (r.error.code === "23503")
      throw new ApiError(
        409,
        "conflict",
        "This property has related records (showings, applications) and can't be deleted. Set its status to inactive instead.",
      );
    throw dbError(r.error);
  }
  if (!r.data) throw notFound("Property");
  await cleanupFiles(photos.data.map((p) => p.image_path));
  return { status: 204 as const };
}

// ---------- Fotos ----------
export async function listImages(ctx: ApiContext, id: string) {
  await ownProperty(ctx, id);
  const r = await supabaseAdmin
    .from("property_images")
    .select("id,image_path,is_primary,sort_order")
    .eq("property_id", id)
    .order("sort_order")
    .order("id");
  if (r.error) throw dbError(r.error);
  return { data: images(r.data) };
}

export async function addImages(ctx: ApiContext, id: string, request: Request) {
  await ownProperty(ctx, id);
  const type = request.headers.get("content-type") ?? "";
  if (!type.includes("multipart/form-data"))
    throw new ApiError(
      415,
      "unsupported_media_type",
      'Upload photos as multipart/form-data in a field named "file".',
    );
  const form = await request.formData();
  const files = form
    .getAll("file")
    .filter((f): f is File => typeof f === "object" && f !== null && "arrayBuffer" in f);
  if (!files.length) throw badRequest('Add at least one photo in a field named "file".');
  const current = await supabaseAdmin
    .from("property_images")
    .select("id", { count: "exact", head: true })
    .eq("property_id", id);
  if ((current.count ?? 0) + files.length > MAX_PROPERTY_IMAGES)
    throw badRequest(`A property can have at most ${MAX_PROPERTY_IMAGES} photos.`);
  const uploaded: string[] = [];
  try {
    for (const file of files) {
      const parsed = imageFileSchema.safeParse({ type: file.type, size: file.size });
      if (!parsed.success)
        throw badRequest(
          `${file.name || "Photo"}: ${parsed.error.issues[0]?.message ?? "invalid image"}.`,
        );
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!imageSignatureMatches(bytes.slice(0, 12), file.type))
        throw badRequest(`${file.name || "Photo"} is not a valid ${IMAGE_TYPES.join(", ")} image.`);
      const path = propertyMediaPath(
        ctx.companyId,
        id,
        `${crypto.randomUUID()}.${imageExtension(file.type)}`,
      );
      const up = await supabaseAdmin.storage
        .from("property-media")
        .upload(path, bytes, { contentType: file.type, upsert: false });
      if (up.error)
        throw new ApiError(500, "server_error", "Couldn't upload a photo. Please try again.");
      uploaded.push(path);
    }
    const r = await supabaseAdmin.rpc("apply_property_images", {
      p_property_id: id,
      p_delete_ids: [],
      p_paths: uploaded,
    });
    if (r.error)
      throw r.error.message.includes("Max 25")
        ? badRequest(`A property can have at most ${MAX_PROPERTY_IMAGES} photos.`)
        : dbError(r.error);
  } catch (error) {
    if (uploaded.length) await supabaseAdmin.storage.from("property-media").remove(uploaded);
    throw error;
  }
  try {
    const { pushPropertyToAirtable } = await import("@/lib/airtable.server");
    await pushPropertyToAirtable(id);
  } catch {
    /* La sincronización programada lo reintenta. */
  }
  return { status: 201, body: await listImages(ctx, id) };
}

export async function deleteImage(ctx: ApiContext, id: string, imageId: string) {
  await ownProperty(ctx, id);
  uuid.parse(imageId);
  const img = await supabaseAdmin
    .from("property_images")
    .select("id")
    .eq("id", imageId)
    .eq("property_id", id)
    .maybeSingle();
  if (!img.data) throw notFound("Photo");
  const r = await supabaseAdmin.rpc("apply_property_images", {
    p_property_id: id,
    p_delete_ids: [imageId],
    p_paths: [],
  });
  if (r.error) throw dbError(r.error);
  await cleanupFiles((r.data as string[] | null) ?? []);
  return { status: 204 as const };
}

// ---------- Catálogos ----------
export async function listCategories(ctx: ApiContext) {
  const { categoryCompany } = await import("@/lib/company-scope.server");
  const r = await supabaseAdmin
    .from("property_categories")
    .select("id,name,is_active")
    .eq("company_id", (await categoryCompany(ctx.companyId)) ?? ctx.companyId)
    .order("sort_order");
  if (r.error) throw dbError(r.error);
  return { data: r.data.map((c) => ({ id: c.id, name: c.name, active: c.is_active !== false })) };
}
export async function listPropertyOptions() {
  const r = await supabaseAdmin
    .from("property_options")
    .select("id,name,group_name,is_active")
    .order("group_name")
    .order("sort_order");
  if (r.error) throw dbError(r.error);
  return {
    data: r.data
      .filter((o) => o.is_active !== false)
      .map((o) => ({ id: o.id, name: o.name, group: o.group_name })),
  };
}
