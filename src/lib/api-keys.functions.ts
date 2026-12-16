// Módulo API del panel: crear, ver, revocar llaves y ver el historial de uso.
// Solo el dueño de la compañía y el Super Admin.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  API_LOGS_PAGE_SIZE,
  MAX_ACTIVE_KEYS,
  apiLogFilters,
  createApiKeyInput,
} from "@/lib/api-keys";

function denied(message = "Only the company owner can manage API keys."): never {
  throw Object.assign(new Error(message), { statusCode: 403 });
}
function setupError(error: { code?: string; message: string }): never {
  if (error.code === "PGRST205" || error.code === "42P01")
    throw new Error(
      "The API isn't set up yet: run docs/sql/paso-29-api-companias.sql in Supabase.",
    );
  throw new Error("Couldn't load the API keys.");
}

// Quién puede administrar llaves y de qué compañía
async function apiAccess(userId: string) {
  const { companyScope } = await import("@/lib/company-scope.server");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const scope = await companyScope(userId);
  if (scope.platform) return { platform: true, companyId: scope.companyId };
  if (!scope.companyId) denied();
  const member = await supabaseAdmin
    .from("company_members")
    .select("is_owner,status")
    .eq("user_id", userId)
    .eq("company_id", scope.companyId)
    .maybeSingle();
  if (!member.data?.is_owner || member.data.status !== "active") denied();
  // Compañía suspendida o con la API deshabilitada por el Super Admin
  const enabled = await supabaseAdmin.rpc("company_api_enabled", { _company: scope.companyId });
  if (!enabled.error && enabled.data !== true) denied();
  return { platform: false, companyId: scope.companyId };
}

export const checkApiAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await apiAccess(context.userId);
    return true;
  });

export const listApiKeys = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const access = await apiAccess(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = supabaseAdmin
      .from("api_keys")
      .select(
        "id,name,access,prefix,created_at,expires_at,revoked_at,last_used_at,last_used_ip,company_id,company:companies(name),creator:profiles!api_keys_created_by_fkey(name,email)",
      )
      .order("created_at", { ascending: false });
    if (access.companyId) q = q.eq("company_id", access.companyId);
    const r = await q;
    if (r.error) setupError(r.error);
    const companies =
      access.platform && !access.companyId
        ? ((
            await supabaseAdmin
              .from("companies")
              .select("id,name")
              .eq("status", "active")
              .order("name")
          ).data ?? [])
        : [];
    return {
      platform: access.platform,
      companyId: access.companyId,
      companies,
      keys: r.data.map((k) => {
        const company = Array.isArray(k.company) ? k.company[0] : k.company;
        const creator = Array.isArray(k.creator) ? k.creator[0] : k.creator;
        return {
          id: k.id,
          name: k.name,
          access: k.access as "read" | "write",
          prefix: k.prefix,
          createdAt: k.created_at,
          expiresAt: k.expires_at,
          revokedAt: k.revoked_at,
          lastUsedAt: k.last_used_at,
          lastUsedIp: k.last_used_ip,
          companyId: k.company_id,
          companyName: company?.name ?? null,
          createdBy: creator ? creator.name || creator.email : null,
        };
      }),
    };
  });

export const createApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => createApiKeyInput.parse(v))
  .handler(async ({ data, context }) => {
    const access = await apiAccess(context.userId);
    const companyId = access.companyId ?? (access.platform ? (data.companyId ?? null) : null);
    if (!companyId) throw new Error("Select the company this key belongs to.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { generateApiKey, hashApiKey } = await import("@/lib/api/core.server");
    // Vence al final del día elegido (hora de Boston)
    let expiresAt: string | null = null;
    if (data.expiresOn) {
      const end = new Date(`${data.expiresOn}T23:59:59-05:00`);
      if (Number.isNaN(end.getTime()) || end.getTime() <= Date.now())
        throw new Error("The expiration date must be in the future.");
      expiresAt = end.toISOString();
    }
    const company = await supabaseAdmin
      .from("companies")
      .select("id,status")
      .eq("id", companyId)
      .maybeSingle();
    if (!company.data) throw new Error("Company not found.");
    const active = await supabaseAdmin
      .from("api_keys")
      .select("id,expires_at", { count: "exact" })
      .eq("company_id", companyId)
      .is("revoked_at", null);
    if (active.error) setupError(active.error);
    const live = (active.data ?? []).filter(
      (k) => !k.expires_at || Date.parse(k.expires_at) > Date.now(),
    );
    if (live.length >= MAX_ACTIVE_KEYS)
      throw new Error(
        `A company can have at most ${MAX_ACTIVE_KEYS} active keys. Revoke one first.`,
      );
    const { key, prefix } = generateApiKey();
    const r = await supabaseAdmin
      .from("api_keys")
      .insert({
        company_id: companyId,
        name: data.name,
        access: data.access,
        prefix,
        key_hash: await hashApiKey(key),
        created_by: context.userId,
        expires_at: expiresAt,
      })
      .select("id")
      .single();
    if (r.error) setupError(r.error);
    const { companyScope, auditPlatform } = await import("@/lib/company-scope.server");
    await auditPlatform(
      await companyScope(context.userId),
      context.userId,
      companyId,
      "api_key.create",
      "api_key",
      r.data.id,
      {
        name: data.name,
        access: data.access,
      },
    );
    // La llave completa solo se muestra esta vez; en la base de datos queda solo su huella.
    return { id: r.data.id, key };
  });

export const revokeApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ id: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const access = await apiAccess(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const row = await supabaseAdmin
      .from("api_keys")
      .select("id,company_id,revoked_at,name")
      .eq("id", data.id)
      .maybeSingle();
    if (!row.data || (access.companyId && row.data.company_id !== access.companyId))
      throw new Error("Key not found.");
    if (row.data.revoked_at) return true;
    const r = await supabaseAdmin
      .from("api_keys")
      .update({ revoked_at: new Date().toISOString(), revoked_by: context.userId })
      .eq("id", data.id);
    if (r.error) throw new Error("Couldn't revoke the key.");
    const { companyScope, auditPlatform } = await import("@/lib/company-scope.server");
    await auditPlatform(
      await companyScope(context.userId),
      context.userId,
      row.data.company_id,
      "api_key.revoke",
      "api_key",
      data.id,
      {
        name: row.data.name,
      },
    );
    return true;
  });

export const listApiLogs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => apiLogFilters.parse(v))
  .handler(async ({ data, context }) => {
    const access = await apiAccess(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = supabaseAdmin
      .from("api_request_logs")
      .select("id,key_id,method,path,status,ip,duration_ms,created_at,company_id", {
        count: "exact",
      })
      .order("created_at", { ascending: false });
    if (access.companyId) q = q.eq("company_id", access.companyId);
    if (data.keyId) q = q.eq("key_id", data.keyId);
    const from = (data.page - 1) * API_LOGS_PAGE_SIZE;
    const r = await q.range(from, from + API_LOGS_PAGE_SIZE - 1);
    if (r.error) setupError(r.error);
    return {
      rows: r.data.map((l) => ({
        id: l.id,
        keyId: l.key_id,
        method: l.method,
        path: l.path,
        status: l.status,
        ip: l.ip,
        durationMs: l.duration_ms,
        createdAt: l.created_at,
      })),
      total: r.count ?? 0,
    };
  });
