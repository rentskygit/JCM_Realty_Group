// Herramientas de solo lectura del asistente. Cada herramienta se ofrece y se vuelve a verificar
// en el servidor según los permisos REALES del usuario (nunca se confía en lo que diga el modelo).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { API_ROUTES } from "@/lib/api-docs";
import { CLIENT_STATUS_LABELS, type ClientStatus } from "@/lib/clients";
import { isCompanyId } from "@/lib/company";
import type { ChatViewer } from "@/lib/chatbot-guide";

// ---------- Quién pregunta ----------
export async function resolveViewer(
  token: string | null,
  selectedCompany: string | null,
): Promise<ChatViewer> {
  const guest: ChatViewer = {
    kind: "guest",
    userId: null,
    name: null,
    superAdmin: false,
    isOwner: false,
    companyId: null,
    companyName: null,
    companyIsOperator: false,
    modules: [],
  };
  if (!token) return guest;
  const { data: who } = await supabaseAdmin.auth.getUser(token);
  const userId = who.user?.id;
  if (!userId) return guest;

  const [profile, roles, member] = await Promise.all([
    supabaseAdmin.from("profiles").select("name,email").eq("id", userId).maybeSingle(),
    supabaseAdmin.from("user_roles").select("role").eq("user_id", userId),
    supabaseAdmin
      .from("company_members")
      .select("company_id,is_owner,company:companies(name,status,is_operator)")
      .eq("user_id", userId)
      .eq("status", "active")
      .maybeSingle(),
  ]);
  const name = profile.data?.name || profile.data?.email || null;
  const superAdmin = (roles.data ?? []).some((r) => r.role === "super_admin");
  const m = member.data as {
    company_id: string;
    is_owner: boolean;
    company: { name: string; status: string; is_operator: boolean } | null;
  } | null;
  if (!superAdmin && !m) return { ...guest, kind: "client", userId, name };

  // Compañía con la que trabaja: la suya; el Super Admin, la elegida en el selector o JCM.
  let companyId = m?.company_id ?? null;
  let companyName = m?.company?.name ?? null;
  let companyIsOperator = Boolean(m?.company?.is_operator);
  if (superAdmin) {
    let chosen = isCompanyId(selectedCompany) ? selectedCompany : null;
    if (!chosen) {
      const op = await supabaseAdmin.rpc("operator_company");
      chosen = typeof op.data === "string" ? op.data : null;
    }
    if (chosen) {
      const c = await supabaseAdmin
        .from("companies")
        .select("id,name,is_operator")
        .eq("id", chosen)
        .maybeSingle();
      if (c.data) {
        companyId = c.data.id;
        companyName = c.data.name;
        companyIsOperator = c.data.is_operator;
      }
    }
  }

  const keys = await supabaseAdmin.from("modules").select("key").eq("is_active", true);
  const allKeys = (keys.data ?? []).map((k) => k.key as string);
  let modules: string[];
  if (superAdmin) modules = allKeys;
  else {
    const checks = await Promise.all(
      allKeys.map((key) => supabaseAdmin.rpc("has_module", { _uid: userId, _module: key })),
    );
    modules = allKeys.filter((_, i) => checks[i]!.data === true);
  }
  return {
    kind: "staff",
    userId,
    name,
    superAdmin,
    isOwner: Boolean(m?.is_owner),
    companyId,
    companyName,
    companyIsOperator,
    modules,
  };
}

// ---------- Definición de herramientas (formato OpenAI) ----------
type Tool = {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

function staffEndpoints(viewer: ChatViewer) {
  if (viewer.kind !== "staff" || !viewer.companyId) return [];
  return API_ROUTES.filter((r) => r.method === "GET" && r.path !== "/me").filter((r) => {
    const route = READ_MODULES.get(r.path);
    return (
      route === null ||
      (route !== undefined && (viewer.superAdmin || viewer.modules.includes(route)))
    );
  });
}
// Módulo requerido por cada ruta de lectura (se llena desde el enrutador de la API)
let READ_MODULES = new Map<string, string | null>();
async function loadReadModules() {
  if (READ_MODULES.size) return;
  const { READ_ROUTES } = await import("@/lib/api/router.server");
  READ_MODULES = new Map(READ_ROUTES.map((r) => [r.path, r.module]));
}

export async function toolsFor(viewer: ChatViewer): Promise<Tool[]> {
  await loadReadModules();
  const tools: Tool[] = [
    {
      type: "function",
      function: {
        name: "search_apartments",
        description:
          "Search the apartments currently available on the website (public data). Use it for any question about available apartments, prices, cities, bedrooms or pets.",
        parameters: {
          type: "object",
          properties: {
            text: { type: "string", description: "Address, street, neighborhood or keyword" },
            city: { type: "string" },
            bedrooms: {
              type: "string",
              description: "Category name, e.g. Studio, 1 Bedroom, 2 Bedrooms",
            },
            min_rent: { type: "number" },
            max_rent: { type: "number" },
            pets: { type: "boolean", description: "true = only pet-friendly" },
          },
          additionalProperties: false,
        },
      },
    },
  ];
  if (viewer.kind === "client")
    tools.push({
      type: "function",
      function: {
        name: "my_account",
        description:
          "The signed-in client's own status: profile, client status, qualification, application and upcoming showings. Use it for 'my' questions and to suggest the next step.",
        parameters: { type: "object", properties: {}, additionalProperties: false },
      },
    });
  const endpoints = staffEndpoints(viewer);
  if (endpoints.length)
    tools.push({
      type: "function",
      function: {
        name: "read_data",
        description: `Read data of the company ${viewer.companyName ?? ""} with the user's own permissions (read-only). Endpoints:\n${endpoints
          .map(
            (r) =>
              `${r.path} — ${r.summary}${r.query?.length ? ` Query: ${r.query.map((q) => `${q.name} (${q.description})`).join("; ")}` : ""}`,
          )
          .join(
            "\n",
          )}\nReplace :id with the "id" argument. Results are paginated (default 10). Dates are YYYY-MM-DD.`,
        parameters: {
          type: "object",
          properties: {
            endpoint: { type: "string", enum: endpoints.map((r) => r.path) },
            id: { type: "string", description: "Record id for endpoints with :id" },
            query: {
              type: "object",
              description: 'Query parameters as strings, e.g. {"status":"new","page":"1"}',
              additionalProperties: { type: "string" },
            },
          },
          required: ["endpoint"],
          additionalProperties: false,
        },
      },
    });
  return tools;
}

// ---------- Ejecución ----------
const MAX_RESULT = 7000;
function compact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(compact);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([k, v]) => v !== null && v !== "" && !/image|photo|logo/i.test(k))
        .map(([k, v]) => [k, compact(v)]),
    );
  return value;
}
function output(value: unknown) {
  const text = JSON.stringify(compact(value));
  return text.length > MAX_RESULT
    ? `${text.slice(0, MAX_RESULT)}… (truncated: ask for a narrower search or the next page)`
    : text;
}

type ApartmentRow = {
  slug: string;
  address: string;
  unit_type: string;
  city: string | null;
  zip_code: string;
  rent: number | null;
  bathrooms: string | null;
  square_feet: number | null;
  available_date: string | null;
  pet_friendly: boolean | null;
  property_categories: { name: string } | null;
};

async function searchApartments(args: Record<string, unknown>) {
  const { data, error } = await supabaseAdmin
    .from("properties")
    .select(
      "slug,address,unit_type,city,zip_code,rent,bathrooms,square_feet,available_date,pet_friendly,property_categories(name)",
    )
    .eq("status", "active");
  if (error) return output({ error: "Couldn't load apartments." });
  const norm = (v: unknown) =>
    String(v ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .trim();
  const text = norm(args["text"]);
  const city = norm(args["city"]);
  const beds = norm(args["bedrooms"]);
  const min = typeof args["min_rent"] === "number" ? args["min_rent"] : null;
  const max = typeof args["max_rent"] === "number" ? args["max_rent"] : null;
  const rows = (data as unknown as ApartmentRow[]).filter((p) => {
    if (city && !norm(p.city).includes(city)) return false;
    if (beds && !norm(p.property_categories?.name).includes(beds.replace(/s$/, ""))) return false;
    if (min !== null && (p.rent ?? 0) < min) return false;
    if (max !== null && (p.rent ?? Infinity) > max) return false;
    if (args["pets"] === true && !p.pet_friendly) return false;
    if (text && !norm(`${p.address} ${p.unit_type} ${p.city} ${p.zip_code}`).includes(text))
      return false;
    return true;
  });
  return output({
    total: rows.length,
    apartments: rows.slice(0, 8).map((p) => ({
      address: `${p.address}${p.unit_type ? ` (${p.unit_type})` : ""}${p.city ? `, ${p.city}` : ""} ${p.zip_code}`,
      rent: p.rent,
      bedrooms: p.property_categories?.name,
      bathrooms: p.bathrooms,
      sqft: p.square_feet,
      available: p.available_date,
      petFriendly: p.pet_friendly,
      page: `/apartments/${p.slug}`,
    })),
  });
}

async function myAccount(viewer: ChatViewer) {
  const id = viewer.userId!;
  const today = new Date().toISOString().slice(0, 10);
  const [qual, draft, app, pipeline, showings] = await Promise.all([
    supabaseAdmin
      .from("qualifications")
      .select("submitted_at,updated_at,data")
      .eq("user_id", id)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabaseAdmin.from("qualification_drafts").select("updated_at").eq("user_id", id).maybeSingle(),
    supabaseAdmin
      .from("applications")
      .select("submitted_at,updated_at")
      .eq("user_id", id)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabaseAdmin
      .from("client_pipeline")
      .select("status,updated_at")
      .eq("client_id", id)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabaseAdmin
      .from("showings")
      .select("showing_date,showing_time,status,property:properties(address,city,slug)")
      .eq("user_id", id)
      .gte("showing_date", today)
      .order("showing_date")
      .order("time_order")
      .limit(10),
  ]);
  const data = (qual.data?.data ?? {}) as Record<string, unknown>;
  const status = pipeline.data?.status as ClientStatus | undefined;
  return output({
    name: viewer.name,
    clientStatus: status ? (CLIENT_STATUS_LABELS[status] ?? status) : "New",
    qualification: qual.data
      ? {
          sent: true,
          path: data["has_voucher"] ? "voucher" : "standard",
          lastUpdate: qual.data.updated_at,
        }
      : { sent: false, unfinishedProgressSaved: Boolean(draft.data) },
    application: app.data ? { sent: true, lastUpdate: app.data.updated_at } : { sent: false },
    upcomingShowings: (
      (showings.data ?? []) as unknown as {
        showing_date: string;
        showing_time: string;
        status: string;
        property: { address: string; city: string | null; slug: string } | null;
      }[]
    ).map((s) => ({
      date: s.showing_date,
      time: s.showing_time,
      status: s.status,
      property: s.property
        ? `${s.property.address}${s.property.city ? `, ${s.property.city}` : ""}`
        : null,
      page: s.property ? `/apartments/${s.property.slug}` : null,
    })),
  });
}

async function readData(viewer: ChatViewer, args: Record<string, unknown>) {
  await loadReadModules();
  const endpoint = String(args["endpoint"] ?? "");
  // Se vuelve a comprobar que la ruta esté permitida para ESTE usuario
  const allowedPaths = new Set(staffEndpoints(viewer).map((r) => r.path));
  if (!allowedPaths.has(endpoint)) return output({ error: "Not available with your permissions." });
  const id = typeof args["id"] === "string" ? args["id"].trim() : "";
  if (endpoint.includes(":id") && !/^[0-9a-f-]{36}$/i.test(id))
    return output({ error: "This endpoint needs a valid record id (use a list endpoint first)." });
  const path = endpoint.replace(":id", encodeURIComponent(id));
  const query = new URLSearchParams();
  const raw = args["query"];
  if (raw && typeof raw === "object")
    for (const [k, v] of Object.entries(raw as Record<string, unknown>))
      if (typeof v === "string" || typeof v === "number") query.set(k, String(v).slice(0, 200));
  if (!query.has("limit")) query.set("limit", "10");
  if (Number(query.get("limit")) > 25) query.set("limit", "25");

  const { runReadRoute } = await import("@/lib/api/router.server");
  const { toApiError } = await import("@/lib/api/core.server");
  try {
    const result = await runReadRoute(
      {
        keyId: "chatbot",
        keyName: "Assistant",
        access: "read",
        companyId: viewer.companyId!,
        companyName: viewer.companyName ?? "",
        actor: viewer.userId!,
        scope: { platform: viewer.superAdmin, companyId: viewer.companyId },
        ip: null,
        query,
        request: new Request(`https://jcmrealtygroup.com/api/v1${path}?${query}`),
        body: async () => ({}),
        modules: new Map(viewer.modules.map((m) => [m, true])),
      },
      path,
    );
    return output(result);
  } catch (error) {
    const e = toApiError(error);
    return output({ error: e.message });
  }
}

export async function runTool(viewer: ChatViewer, name: string, argsText: string) {
  let args: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(argsText || "{}");
    if (parsed && typeof parsed === "object") args = parsed as Record<string, unknown>;
  } catch {
    return output({ error: "Invalid arguments." });
  }
  if (name === "search_apartments") return searchApartments(args);
  if (name === "my_account" && viewer.kind === "client") return myAccount(viewer);
  if (name === "read_data" && viewer.kind === "staff") return readData(viewer, args);
  return output({ error: "Not available with your permissions." });
}
