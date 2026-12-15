// Enrutador de la API de compañías: método + ruta → endpoint, con módulo requerido.
import {
  ApiError,
  authenticate,
  checkRateLimit,
  clientIp,
  errorResponse,
  hasModule,
  json,
  logRequest,
  readJson,
  requireModule,
  toApiError,
  type ApiContext,
} from "./core.server";
import * as properties from "./properties.server";
import * as clients from "./clients.server";
import * as showings from "./showings.server";
import { API_ROUTES } from "@/lib/api-docs";

type Result = { data?: unknown; meta?: unknown } | { status: number; body?: unknown };
type Handler = (ctx: ApiContext, params: string[], request: Request) => Promise<Result> | Result;
type Route = { method: string; path: string; module: string | null; handler: Handler };

const body = (ctx: ApiContext) => ctx.body();

// El orden importa: las rutas fijas van antes que las de ":id".
const ROUTES: Route[] = [
  { method: "GET", path: "/me", module: null, handler: (ctx) => me(ctx) },
  // Propiedades
  {
    method: "GET",
    path: "/properties",
    module: "properties",
    handler: (ctx) => properties.listProperties(ctx),
  },
  {
    method: "POST",
    path: "/properties",
    module: "properties",
    handler: async (ctx) => properties.createProperty(ctx, await body(ctx)),
  },
  {
    method: "GET",
    path: "/properties/:id",
    module: "properties",
    handler: (ctx, [id]) => properties.getProperty(ctx, id!),
  },
  {
    method: "PATCH",
    path: "/properties/:id",
    module: "properties",
    handler: async (ctx, [id]) => properties.updateProperty(ctx, id!, await body(ctx)),
  },
  {
    method: "DELETE",
    path: "/properties/:id",
    module: "properties",
    handler: (ctx, [id]) => properties.deleteProperty(ctx, id!),
  },
  {
    method: "GET",
    path: "/properties/:id/images",
    module: "properties",
    handler: (ctx, [id]) => properties.listImages(ctx, id!),
  },
  {
    method: "POST",
    path: "/properties/:id/images",
    module: "properties",
    handler: (ctx, [id], req) => properties.addImages(ctx, id!, req),
  },
  {
    method: "DELETE",
    path: "/properties/:id/images/:id",
    module: "properties",
    handler: (ctx, [id, img]) => properties.deleteImage(ctx, id!, img!),
  },
  {
    method: "GET",
    path: "/categories",
    module: "properties",
    handler: (ctx) => properties.listCategories(ctx),
  },
  {
    method: "GET",
    path: "/property-options",
    module: "properties",
    handler: () => properties.listPropertyOptions(),
  },
  // Clientes
  {
    method: "GET",
    path: "/clients",
    module: "clients",
    handler: (ctx) => clients.listClients(ctx),
  },
  { method: "GET", path: "/agents", module: "clients", handler: (ctx) => clients.listAgents(ctx) },
  {
    method: "GET",
    path: "/clients/:id",
    module: "clients",
    handler: (ctx, [id]) => clients.getClient(ctx, id!),
  },
  {
    method: "GET",
    path: "/clients/:id/status-history",
    module: "clients",
    handler: (ctx, [id]) => clients.getClientStatusHistory(ctx, id!),
  },
  {
    method: "PUT",
    path: "/clients/:id/status",
    module: "clients",
    handler: async (ctx, [id]) => clients.setClientStatus(ctx, id!, await body(ctx)),
  },
  {
    method: "PUT",
    path: "/clients/:id/assignment",
    module: "clients_assign",
    handler: async (ctx, [id]) => clients.setClientAssignment(ctx, id!, await body(ctx)),
  },
  {
    method: "GET",
    path: "/clients/:id/notes",
    module: "clients",
    handler: (ctx, [id]) => clients.listClientNotes(ctx, id!),
  },
  {
    method: "POST",
    path: "/clients/:id/notes",
    module: "clients",
    handler: async (ctx, [id]) => clients.addClientNote(ctx, id!, await body(ctx)),
  },
  {
    method: "GET",
    path: "/clients/:id/property-applications",
    module: "applications",
    handler: (ctx, [id]) => clients.listClientPropertyApplications(ctx, id!),
  },
  // Qualifications
  {
    method: "GET",
    path: "/qualifications",
    module: "qualifications",
    handler: (ctx) => clients.listQualifications(ctx),
  },
  {
    method: "POST",
    path: "/qualifications",
    module: "qualifications",
    handler: async (ctx) => clients.createQualification(ctx, await body(ctx)),
  },
  {
    method: "GET",
    path: "/qualifications/:id",
    module: "qualifications",
    handler: (ctx, [id]) => clients.getQualification(ctx, id!),
  },
  {
    method: "PATCH",
    path: "/qualifications/:id",
    module: "qualifications",
    handler: async (ctx, [id]) => clients.updateQualification(ctx, id!, await body(ctx), false),
  },
  {
    method: "PUT",
    path: "/qualifications/:id",
    module: "qualifications",
    handler: async (ctx, [id]) => clients.updateQualification(ctx, id!, await body(ctx), true),
  },
  // Applications
  {
    method: "GET",
    path: "/applications",
    module: "applications",
    handler: (ctx) => clients.listApplications(ctx),
  },
  {
    method: "POST",
    path: "/applications",
    module: "applications",
    handler: async (ctx) => clients.createApplication(ctx, await body(ctx)),
  },
  {
    method: "GET",
    path: "/applications/:id",
    module: "applications",
    handler: (ctx, [id]) => clients.getApplication(ctx, id!),
  },
  {
    method: "PATCH",
    path: "/applications/:id",
    module: "applications",
    handler: async (ctx, [id]) => clients.updateApplication(ctx, id!, await body(ctx), false),
  },
  {
    method: "PUT",
    path: "/applications/:id",
    module: "applications",
    handler: async (ctx, [id]) => clients.updateApplication(ctx, id!, await body(ctx), true),
  },
  {
    method: "POST",
    path: "/property-applications",
    module: "applications",
    handler: async (ctx) => clients.sendPropertyApplication(ctx, await body(ctx)),
  },
  {
    method: "POST",
    path: "/property-applications/:id/withdraw",
    module: "applications",
    handler: (ctx, [id]) => clients.withdrawPropertyApplication(ctx, id!),
  },
  // Revisión del dueño
  {
    method: "GET",
    path: "/owner-reviews",
    module: "owner_reviews",
    handler: (ctx) => clients.listOwnerReviews(ctx),
  },
  {
    method: "GET",
    path: "/owner-reviews/:id",
    module: "owner_reviews",
    handler: (ctx, [id]) => clients.getOwnerReview(ctx, id!),
  },
  {
    method: "POST",
    path: "/owner-reviews/:id/decision",
    module: "owner_reviews",
    handler: async (ctx, [id]) => clients.decideOwnerReview(ctx, id!, await body(ctx)),
  },
  // Showings
  {
    method: "GET",
    path: "/showings",
    module: "showings",
    handler: (ctx) => showings.listShowings(ctx),
  },
  {
    method: "GET",
    path: "/showing-times",
    module: "showings",
    handler: () => showings.listShowingTimes(),
  },
  {
    method: "POST",
    path: "/showings",
    module: "showings",
    handler: async (ctx) => showings.createShowing(ctx, await body(ctx)),
  },
  {
    method: "GET",
    path: "/showings/:id",
    module: "showings",
    handler: (ctx, [id]) => showings.getShowing(ctx, id!),
  },
  {
    method: "PATCH",
    path: "/showings/:id",
    module: "showings",
    handler: async (ctx, [id]) => showings.updateShowing(ctx, id!, await body(ctx)),
  },
  {
    method: "DELETE",
    path: "/showings/:id",
    module: "showings",
    handler: (ctx, [id]) => showings.deleteShowing(ctx, id!),
  },
];

// Para la documentación: comprueba que cada ruta documentada exista (y viceversa)
export const ROUTE_KEYS = ROUTES.map((r) => `${r.method} ${r.path}`);
export const DOCUMENTED_KEYS = API_ROUTES.map((r) => `${r.method} ${r.path}`);

const MODULES = [
  "properties",
  "clients",
  "clients_assign",
  "qualifications",
  "applications",
  "owner_reviews",
  "showings",
  "showings_all",
];
async function me(ctx: ApiContext) {
  const enabled: string[] = [];
  for (const m of MODULES) if (await hasModule(ctx, m)) enabled.push(m);
  return {
    data: {
      company: { id: ctx.companyId, name: ctx.companyName },
      key: { id: ctx.keyId, name: ctx.keyName, access: ctx.access },
      modules: enabled,
    },
  };
}

function match(method: string, path: string) {
  const parts = path.split("/").filter(Boolean);
  let pathMatched = false;
  for (const route of ROUTES) {
    const pattern = route.path.split("/").filter(Boolean);
    if (pattern.length !== parts.length) continue;
    const params: string[] = [];
    let ok = true;
    for (let i = 0; i < pattern.length; i++) {
      if (pattern[i] === ":id") params.push(decodeURIComponent(parts[i]!));
      else if (pattern[i] !== parts[i]) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    pathMatched = true;
    if (route.method === method) return { route, params };
  }
  if (pathMatched)
    throw new ApiError(405, "method_not_allowed", `${method} is not allowed on this path.`);
  throw new ApiError(
    404,
    "not_found",
    "This endpoint doesn't exist. See https://jcmrealtygroup.com/developers/api",
  );
}

// ---------- Asistente (chatbot) ----------
// Solo lectura y con los permisos del usuario que pregunta (no los del dueño de la compañía).
export const READ_ROUTES = ROUTES.filter((r) => r.method === "GET" && r.path !== "/me").map(
  (r) => ({ path: r.path, module: r.module }),
);
export async function runReadRoute(ctx: ApiContext, path: string) {
  const { route, params } = match("GET", path);
  if (route.path === "/me") throw new ApiError(404, "not_found", "Not available.");
  if (route.module) await requireModule(ctx, route.module);
  return route.handler(ctx, params, ctx.request);
}

// Atiende una solicitud a /api/v1/<path>
export async function handleApiRequest(request: Request, path: string) {
  const started = Date.now();
  const method = request.method.toUpperCase();
  const ip = clientIp(request);
  const url = new URL(request.url);
  const cleanPath = `/${path.replace(/^\/+|\/+$/g, "")}`;
  let auth: Awaited<ReturnType<typeof authenticate>> | null = null;
  let headers: Record<string, string> = {};
  let response: Response;
  try {
    auth = await authenticate(request);
    headers = await checkRateLimit(auth.keyId);
    const { route, params } = match(method, cleanPath);
    if (method !== "GET" && auth.access !== "write")
      throw new ApiError(
        403,
        "read_only_key",
        "This API key is read-only. Use a Read & write key to make changes.",
      );
    let parsed: Promise<unknown> | null = null;
    const ctx: ApiContext = {
      keyId: auth.keyId,
      keyName: auth.keyName,
      access: auth.access,
      companyId: auth.companyId,
      companyName: auth.companyName,
      actor: auth.actor,
      scope: { platform: false, companyId: auth.companyId },
      ip,
      query: url.searchParams,
      request,
      body: () => (parsed ??= readJson(request)),
      modules: new Map(),
    };
    if (route.module) await requireModule(ctx, route.module);
    const result = await route.handler(ctx, params, request);
    if ("status" in result && typeof result.status === "number") {
      response =
        result.status === 204
          ? new Response(null, { status: 204, headers })
          : json(result.body ?? {}, result.status, headers);
    } else response = json(result, 200, headers);
  } catch (error) {
    const apiError = toApiError(error);
    const extra = (error as { headers?: Record<string, string> }).headers ?? {};
    response = errorResponse(apiError, { ...headers, ...extra });
  }
  if (auth)
    await logRequest({
      keyId: auth.keyId,
      companyId: auth.companyId,
      method,
      path: cleanPath + (url.search ? url.search.slice(0, 200) : ""),
      status: response.status,
      ip,
      started,
      touchKey: !auth.lastUsedAt || Date.now() - Date.parse(auth.lastUsedAt) > 60_000,
    });
  return response;
}
