// Llaves de la API de compañías: valores compartidos por el panel, el servidor y la documentación.
import { z } from "zod";

export const API_ACCESS = ["read", "write"] as const;
export type ApiAccess = (typeof API_ACCESS)[number];
export const API_ACCESS_LABELS: Record<ApiAccess, string> = {
  read: "Read only",
  write: "Read & write",
};
export const API_ACCESS_HELP: Record<ApiAccess, string> = {
  read: "Can list and view everything the company owner can see. It cannot create, change or delete anything.",
  write:
    "Can do everything the company owner can do in the API: list, view, create, change and delete.",
};
// Máximo de llaves activas por compañía y de solicitudes por minuto por llave
export const MAX_ACTIVE_KEYS = 20;
export const RATE_LIMIT_PER_MINUTE = 120;
export const API_KEY_PREFIX = "jcm_";

export const createApiKeyInput = z.object({
  name: z.string().trim().min(1, "Give the key a name.").max(80, "Use at most 80 characters."),
  access: z.enum(API_ACCESS),
  // Fecha opcional (AAAA-MM-DD) en que la llave deja de funcionar
  expiresOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.")
    .nullable(),
  companyId: z.uuid().nullable().optional(),
});
export type CreateApiKeyInput = z.infer<typeof createApiKeyInput>;

export type ApiKeyStatus = "active" | "expired" | "revoked";
export function apiKeyStatus(
  key: { revoked_at: string | null; expires_at: string | null },
  now = Date.now(),
): ApiKeyStatus {
  if (key.revoked_at) return "revoked";
  if (key.expires_at && Date.parse(key.expires_at) <= now) return "expired";
  return "active";
}

export const apiLogFilters = z.object({
  keyId: z.uuid().nullable().catch(null),
  page: z.number().int().min(1).max(10000).catch(1),
});
export const API_LOGS_PAGE_SIZE = 50;
