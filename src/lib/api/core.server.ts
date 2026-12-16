// Núcleo de la API de compañías (/api/v1): autenticación con llave, permisos del dueño,
// límite de solicitudes, historial de uso y formato de respuestas.
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { CompanyScope } from "@/lib/company-scope.server";
import { API_KEY_PREFIX, RATE_LIMIT_PER_MINUTE, type ApiAccess } from "@/lib/api-keys";

// ---------- Errores ----------
export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
export const notFound = (what = "Resource") => new ApiError(404, "not_found", `${what} not found.`);
export const badRequest = (message: string, details?: unknown) =>
  new ApiError(400, "invalid_request", message, details);

// Errores de las funciones de la base de datos → respuesta de la API
export function dbError(error: { code?: string; message: string }): ApiError {
  if (error.code === "42501")
    return new ApiError(403, "forbidden", error.message || "You don't have access to this.");
  if (error.code === "23505")
    return new ApiError(409, "conflict", "This record conflicts with an existing one.");
  if (error.code === "P0001" || error.code === "22023" || error.code === "23514")
    return badRequest(error.message);
  console.error("[api] database error:", error.code, error.message);
  return new ApiError(500, "server_error", "Something went wrong. Please try again.");
}

// Cualquier error de un endpoint → respuesta JSON consistente
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof z.ZodError)
    return badRequest(
      "Some fields are not valid.",
      error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
    );
  if (error instanceof Error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 403) return new ApiError(403, "forbidden", error.message || "Access denied.");
    if (status === 404 || /not found/i.test(error.message))
      return new ApiError(404, "not_found", error.message);
    // Validaciones de negocio que ya devuelven un mensaje claro en inglés
    if (status && status >= 400 && status < 500) return badRequest(error.message);
    if (/^(Please|The |This |Select|Write|Give|Use |Max |Only |You )/.test(error.message))
      return badRequest(error.message);
  }
  console.error("[api] unexpected error:", error);
  return new ApiError(500, "server_error", "Something went wrong. Please try again.");
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}
export function errorResponse(error: ApiError, headers: Record<string, string> = {}) {
  return json(
    {
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    },
    error.status,
    headers,
  );
}

// ---------- Llaves ----------
const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export function generateApiKey() {
  // 248 = mayor múltiplo de 62 que cabe en un byte: así todos los caracteres son igual de probables
  let body = "";
  while (body.length < 40) {
    const buf = new Uint8Array(64);
    crypto.getRandomValues(buf);
    for (const b of buf) {
      if (b < 248) body += BASE62[b % 62];
      if (body.length === 40) break;
    }
  }
  const key = `${API_KEY_PREFIX}${body}`;
  return { key, prefix: key.slice(0, 12) };
}
export async function hashApiKey(key: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------- Contexto de una solicitud ----------
export type ApiContext = {
  keyId: string;
  keyName: string;
  access: ApiAccess;
  companyId: string;
  companyName: string;
  // La llave actúa como el dueño actual de la compañía
  actor: string;
  scope: CompanyScope;
  ip: string | null;
  query: URLSearchParams;
  request: Request;
  body: () => Promise<unknown>;
  modules: Map<string, boolean>;
};

export function clientIp(request: Request) {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null
  );
}

// Valida la llave del encabezado Authorization: Bearer jcm_...
export async function authenticate(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(\S+)$/i);
  const key = match?.[1] ?? request.headers.get("x-api-key") ?? "";
  if (!key.startsWith(API_KEY_PREFIX) || key.length !== API_KEY_PREFIX.length + 40)
    throw new ApiError(
      401,
      "unauthorized",
      "Send a valid API key in the Authorization header: Bearer <key>.",
    );
  const found = await supabaseAdmin
    .from("api_keys")
    .select(
      "id,name,access,company_id,expires_at,revoked_at,last_used_at,company:companies(id,name,status)",
    )
    .eq("key_hash", await hashApiKey(key))
    .maybeSingle();
  if (found.error) {
    console.error("[api] key lookup failed:", found.error.code, found.error.message);
    throw new ApiError(503, "unavailable", "The API is not available right now.");
  }
  const row = found.data;
  if (!row) throw new ApiError(401, "unauthorized", "This API key is not valid.");
  if (row.revoked_at) throw new ApiError(401, "key_revoked", "This API key was revoked.");
  if (row.expires_at && Date.parse(row.expires_at) <= Date.now())
    throw new ApiError(401, "key_expired", "This API key has expired.");
  const company = Array.isArray(row.company) ? row.company[0] : row.company;
  if (!company || company.status !== "active")
    throw new ApiError(403, "company_inactive", "The company of this API key is not active.");
  {
    const enabled = await supabaseAdmin.rpc("company_api_enabled", { _company: row.company_id });
    if (!enabled.error && enabled.data !== true)
      throw new ApiError(403, "api_disabled", "The API is not enabled for this company.");
  }
  // El dueño actual de la compañía: la llave tiene exactamente sus permisos
  const owner = await supabaseAdmin
    .from("company_members")
    .select("user_id")
    .eq("company_id", row.company_id)
    .eq("is_owner", true)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();
  if (!owner.data)
    throw new ApiError(
      403,
      "no_owner",
      "The company has no active owner, so its API keys can't act.",
    );
  return {
    keyId: row.id,
    keyName: row.name,
    access: (row.access === "write" ? "write" : "read") as ApiAccess,
    companyId: row.company_id,
    companyName: company.name,
    actor: owner.data.user_id,
    lastUsedAt: row.last_used_at,
  };
}

// ¿El dueño tiene el módulo? (mismos módulos que ve en el panel)
export async function requireModule(ctx: ApiContext, moduleKey: string) {
  if (!(await hasModule(ctx, moduleKey)))
    throw new ApiError(
      403,
      "module_not_enabled",
      `The company owner doesn't have the "${moduleKey}" module, so this key can't use it.`,
    );
}
export async function hasModule(ctx: ApiContext, moduleKey: string) {
  const cached = ctx.modules.get(moduleKey);
  if (cached !== undefined) return cached;
  const r = await supabaseAdmin.rpc("has_module", { _uid: ctx.actor, _module: moduleKey });
  const allowed = !r.error && r.data === true;
  ctx.modules.set(moduleKey, allowed);
  return allowed;
}

// Límite de solicitudes por minuto por llave
export async function checkRateLimit(keyId: string) {
  const since = new Date(Date.now() - 60_000).toISOString();
  const r = await supabaseAdmin
    .from("api_request_logs")
    .select("id", { count: "exact", head: true })
    .eq("key_id", keyId)
    .gte("created_at", since);
  const used = r.count ?? 0;
  const remaining = Math.max(0, RATE_LIMIT_PER_MINUTE - used - 1);
  const headers = {
    "X-RateLimit-Limit": String(RATE_LIMIT_PER_MINUTE),
    "X-RateLimit-Remaining": String(remaining),
  };
  if (used >= RATE_LIMIT_PER_MINUTE)
    throw Object.assign(
      new ApiError(
        429,
        "rate_limited",
        `Too many requests. The limit is ${RATE_LIMIT_PER_MINUTE} per minute.`,
      ),
      { headers: { ...headers, "Retry-After": "60" } },
    );
  return headers;
}

// Historial de uso (no bloquea la respuesta si falla)
export async function logRequest(entry: {
  keyId: string;
  companyId: string;
  method: string;
  path: string;
  status: number;
  ip: string | null;
  started: number;
  touchKey: boolean;
}) {
  try {
    await supabaseAdmin.from("api_request_logs").insert({
      key_id: entry.keyId,
      company_id: entry.companyId,
      method: entry.method,
      path: entry.path.slice(0, 300),
      status: entry.status,
      ip: entry.ip,
      duration_ms: Date.now() - entry.started,
    });
    if (entry.touchKey)
      await supabaseAdmin
        .from("api_keys")
        .update({ last_used_at: new Date().toISOString(), last_used_ip: entry.ip })
        .eq("id", entry.keyId);
    // De vez en cuando se borra el historial de más de 90 días
    if (Math.random() < 0.01)
      await supabaseAdmin
        .from("api_request_logs")
        .delete()
        .lt("created_at", new Date(Date.now() - 90 * 86_400_000).toISOString());
  } catch (error) {
    console.error("[api] log failed:", error);
  }
}

// ---------- Utilidades para los endpoints ----------
export const uuid = z.uuid("Use a valid id.");
export function pageParams(query: URLSearchParams, maxLimit = 100) {
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(100000)
    .catch(1)
    .parse(query.get("page") ?? 1);
  const limit = z.coerce
    .number()
    .int()
    .min(1)
    .max(maxLimit)
    .catch(20)
    .parse(query.get("limit") ?? 20);
  return { page, limit, from: (page - 1) * limit, to: page * limit - 1 };
}
export function paged<T>(rows: T[], total: number, page: number, limit: number) {
  return { data: rows, meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
}
export function queryObject(query: URLSearchParams) {
  const out: Record<string, string> = {};
  for (const [k, v] of query.entries()) out[k] = v;
  return out;
}
export function mediaUrl(path: string | null | undefined) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  const origin = process.env["SUPABASE_URL"] ?? "";
  return `${origin}/storage/v1/object/public/property-media/${path.replace(/^\/+/, "")}`;
}
export async function readJson(request: Request): Promise<unknown> {
  const type = request.headers.get("content-type") ?? "";
  if (!type.includes("application/json"))
    throw new ApiError(
      415,
      "unsupported_media_type",
      "Send the body as JSON (Content-Type: application/json).",
    );
  const text = await request.text();
  if (text.length > 512 * 1024)
    throw new ApiError(413, "payload_too_large", "The body is too large.");
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw badRequest("The body is not valid JSON.");
  }
}
