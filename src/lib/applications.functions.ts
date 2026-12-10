import { createServerFn, createMiddleware } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  applicationDataInput,
  applicationFilters,
  applicationServerToday,
  validatedApplication,
} from "@/lib/application-validation";
import type { Json } from "@/integrations/supabase/types";

const idInput = z.object({ id: z.uuid() });
const staff = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ context, next }) => {
    const access = await context.supabase.rpc("has_module", {
      _uid: context.userId,
      _module: "applications",
    });
    if (access.error || !access.data) throw new Error("Access denied");
    const { companyScope } = await import("@/lib/company-scope.server");
    return next({ context: { scope: await companyScope(context.userId) } });
  });
const projection =
  "id,user_id,data,created_at,submitted_at,updated_at,last_edited_by,applicant:profiles!applications_user_id_fkey(name,email),editor:profiles!applications_last_edited_by_fkey(name)" as const;

// ---------- Cliente (cliente de Supabase del usuario, con RLS) ----------
export const getMyApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const result = await context.supabase
      .from("applications")
      .select(projection)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (result.error) throw new Error("Couldn't load your application.");
    // Un cliente no puede leer perfiles del staff: resolvemos solo el editor de su propia fila.
    if (result.data?.last_edited_by && !result.data.editor) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const editor = await supabaseAdmin
        .from("profiles")
        .select("name")
        .eq("id", result.data.last_edited_by)
        .maybeSingle();
      // El nombre de quien editó es solo informativo: si falla, la application igual se muestra.
      if (editor.error) {
        console.error("[applications] Couldn't load the last editor:", editor.error.message);
        return result.data;
      }
      return { ...result.data, editor: editor.data };
    }
    return result.data;
  });

export const saveMyApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: { data: Record<string, unknown> }) =>
    z.object({ data: applicationDataInput }).parse(v),
  )
  .handler(async ({ data, context }) => {
    const payload = validatedApplication(data.data, applicationServerToday()) as Exclude<Json, null>;
    const existing = await context.supabase
      .from("applications")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (existing.error) throw new Error("Couldn't load your application.");
    if (existing.data) {
      const saved = await context.supabase
        .from("applications")
        .update({ data: payload, last_edited_by: context.userId })
        .eq("id", existing.data.id)
        .eq("user_id", context.userId)
        .select("id")
        .single();
      if (saved.error) throw new Error("Couldn't save your application. Please try again.");
      return saved.data.id;
    }
    const inserted = await context.supabase
      .from("applications")
      .insert({ user_id: context.userId, data: payload, last_edited_by: context.userId })
      .select("id")
      .single();
    if (!inserted.error) return inserted.data.id;
    if (inserted.error.code === "23505") {
      const saved = await context.supabase
        .from("applications")
        .update({ data: payload, last_edited_by: context.userId })
        .eq("user_id", context.userId)
        .select("id")
        .single();
      if (!saved.error) return saved.data.id;
    }
    throw new Error("Couldn't save your application. Please try again.");
  });

// ---------- Staff (módulo 'applications', service role) ----------
export const listApplications = createServerFn({ method: "POST" })
  .middleware([staff])
  .inputValidator((v: unknown) => applicationFilters.parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { scopeClientIds } = await import("@/lib/company-scope.server");
    let query = supabaseAdmin
      .from("applications")
      .select(projection, { count: "exact" })
      .order("updated_at", { ascending: false })
      .order("id");
    // A company only sees the applications of its own clients.
    const linked = await scopeClientIds(context.scope);
    if (linked) {
      if (!linked.length) return { rows: [], total: 0, allCompanies: false, companyNames: {} };
      query = query.in("user_id", linked);
    }
    const search = data.search
      .replace(/[^\p{L}\p{N}@+\s_.-]/gu, " ")
      .replace(/[_%]/g, " ")
      .trim();
    if (search) {
      const ids: string[] = [];
      for (let offset = 0; ; offset += 1000) {
        const users = await supabaseAdmin
          .from("profiles")
          .select("id")
          .or(`name.ilike.%${search}%,email.ilike.%${search}%`)
          .order("id")
          .range(offset, offset + 999);
        if (users.error) throw new Error("Couldn't search applicants.");
        ids.push(...(users.data ?? []).map((u) => u.id));
        if ((users.data ?? []).length < 1000) break;
      }
      query = query.or(
        ["legal_first_name", "last_name", "email", "phone"]
          .map((k) => `data->>${k}.ilike.%${search}%`)
          .concat(ids.length ? [`user_id.in.(${ids.join(",")})`] : [])
          .join(","),
      );
    }
    if (data.type !== "all") query = query.eq("data->>applicant_type", data.type);
    if (data.dateFrom) query = query.gte("updated_at", `${data.dateFrom}T00:00:00Z`);
    if (data.dateTo) query = query.lte("updated_at", `${data.dateTo}T23:59:59.999Z`);
    const result = await query.range((data.page - 1) * 20, data.page * 20 - 1);
    if (result.error) throw new Error("Couldn't load applications.");
    const { clientCompanyNames } = await import("@/lib/company-scope.server");
    return {
      rows: result.data ?? [],
      total: result.count ?? 0,
      allCompanies: context.scope.platform && !context.scope.companyId,
      companyNames: await clientCompanyNames(
        context.scope,
        (result.data ?? []).map((row) => row.user_id),
      ),
    };
  });

export const getApplication = createServerFn({ method: "POST" })
  .middleware([staff])
  .inputValidator((v: unknown) => idInput.parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { clientInScope } = await import("@/lib/company-scope.server");
    const result = await supabaseAdmin
      .from("applications")
      .select(projection)
      .eq("id", data.id)
      .single();
    if (result.error || !result.data.user_id || !(await clientInScope(context.scope, result.data.user_id)))
      throw new Error("Application not found.");
    return result.data;
  });

export const listApplicationUsers = createServerFn({ method: "POST" })
  .middleware([staff])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ids: string[] = [];
    for (let offset = 0; ; offset += 1000) {
      const roles = await supabaseAdmin
        .from("user_roles")
        .select("user_id")
        .eq("role", "client")
        .order("user_id")
        .range(offset, offset + 999);
      if (roles.error) throw new Error("Couldn't load client roles.");
      ids.push(...(roles.data ?? []).map((r) => r.user_id));
      if ((roles.data ?? []).length < 1000) break;
    }
    // Staff only pick among the clients of their own company.
    const { scopeClientIds } = await import("@/lib/company-scope.server");
    const linked = await scopeClientIds(context.scope);
    if (linked) {
      const allowed = new Set(linked);
      ids.splice(0, ids.length, ...ids.filter((id) => allowed.has(id)));
    }
    const clients: { id: string; name: string | null; email: string | null }[] = [];
    for (let offset = 0; offset < ids.length; offset += 200) {
      const result = await supabaseAdmin
        .from("profiles")
        .select("id,name,email")
        .in("id", ids.slice(offset, offset + 200));
      if (result.error) throw new Error("Couldn't load clients.");
      clients.push(...(result.data ?? []));
    }
    return clients.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
  });

export const checkUserApplication = createServerFn({ method: "POST" })
  .middleware([staff])
  .inputValidator((v: unknown) => z.object({ userId: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { assertClientInScope } = await import("@/lib/company-scope.server");
    await assertClientInScope(context.scope, data.userId, "The selected user is not one of your clients.");
    const result = await supabaseAdmin
      .from("applications")
      .select("id")
      .eq("user_id", data.userId)
      .maybeSingle();
    if (result.error) throw new Error("Couldn't check this user's application.");
    return result.data?.id ?? null;
  });

export const createApplication = createServerFn({ method: "POST" })
  .middleware([staff])
  .inputValidator((v: unknown) =>
    z.object({ userId: z.uuid(), data: applicationDataInput }).parse(v),
  )
  .handler(async ({ data, context }) => {
    const payload = validatedApplication(data.data, applicationServerToday()) as Exclude<Json, null>;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("save_staff_application", {
      p_actor: context.userId,
      p_id: null as unknown as string,
      p_user_id: data.userId,
      p_data: payload,
      p_company: context.scope.companyId as unknown as string,
    });
    if (result.error) throw new Error(result.error.message);
    const { auditPlatform } = await import("@/lib/company-scope.server");
    await auditPlatform(context.scope, context.userId, context.scope.companyId, "application.save", "application", result.data);
    return result.data;
  });

export const updateApplication = createServerFn({ method: "POST" })
  .middleware([staff])
  .inputValidator((v: unknown) => z.object({ id: z.uuid(), data: applicationDataInput }).parse(v))
  .handler(async ({ data, context }) => {
    const payload = validatedApplication(data.data, applicationServerToday()) as Exclude<Json, null>;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("save_staff_application", {
      p_actor: context.userId,
      p_id: data.id,
      p_user_id: null as unknown as string,
      p_data: payload,
      p_company: context.scope.companyId as unknown as string,
    });
    if (result.error) throw new Error(result.error.message);
    const { auditPlatform } = await import("@/lib/company-scope.server");
    await auditPlatform(context.scope, context.userId, context.scope.companyId, "application.save", "application", result.data);
    return result.data;
  });
