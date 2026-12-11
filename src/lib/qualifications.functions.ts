import { createServerFn, createMiddleware } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  qualificationDataInput,
  qualificationFilters,
  serverToday,
  validatedQualification,
} from "@/lib/qualification-validation";
import type { Json } from "@/integrations/supabase/types";
const idInput = z.object({ id: z.uuid() });
// Al enviar la qualification, el progreso guardado de ese usuario ya no hace falta.
async function clearDraft(userId: string | null) {
  if (!userId) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("qualification_drafts").delete().eq("user_id", userId);
}
// Copia a Airtable lo guardado (si Airtable falla, el guardado en la web sigue siendo válido).
async function pushToAirtable(id: string) {
  try {
    const { pushQualification } = await import("@/lib/airtable-qualifications.server");
    await pushQualification(id);
  } catch (error) {
    console.error("[airtable] qualification push failed:", error);
  }
}
const writeInput = z.object({ userId: z.uuid().nullable(), data: qualificationDataInput });
const staff = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ context, next }) => {
    const access = await context.supabase.rpc("has_module", {
      _uid: context.userId,
      _module: "qualifications",
    });
    if (access.error || !access.data) throw new Error("Access denied");
    const { companyScope } = await import("@/lib/company-scope.server");
    return next({ context: { scope: await companyScope(context.userId) } });
  });
const projection =
  "id,user_id,data,created_at,submitted_at,updated_at,last_edited_by,applicant:profiles!qualifications_user_id_fkey(name,email),editor:profiles!qualifications_last_edited_by_fkey(name)" as const;
export const getMyQualification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const result = await context.supabase
      .from("qualifications")
      .select(projection)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (result.error) throw new Error("Couldn't load your qualification.");
    // A client cannot enumerate staff profiles. Resolve only the editor of their verified owned row.
    if (result.data?.last_edited_by && !result.data.editor) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const editor = await supabaseAdmin
        .from("profiles")
        .select("name")
        .eq("id", result.data.last_edited_by)
        .maybeSingle();
      if (editor.error) throw new Error("Couldn't load the last editor.");
      return { ...result.data, editor: editor.data };
    }
    return result.data;
  });
export const saveMyQualification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: { data: Record<string, unknown> }) =>
    z.object({ data: qualificationDataInput }).parse(v),
  )
  .handler(async ({ data, context }) => {
    const payload = validatedQualification(data.data, serverToday()) as Exclude<Json, null>;
    const existing = await context.supabase
      .from("qualifications")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (existing.error) throw new Error("Couldn't load your qualification.");
    if (existing.data) {
      const saved = await context.supabase
        .from("qualifications")
        .update({ data: payload, last_edited_by: context.userId })
        .eq("id", existing.data.id)
        .eq("user_id", context.userId)
        .select("id")
        .single();
      if (saved.error) throw new Error("Couldn't save your qualification. Please try again.");
      await clearDraft(context.userId);
      await pushToAirtable(saved.data.id);
      return saved.data.id;
    }
    const inserted = await context.supabase
      .from("qualifications")
      .insert({ user_id: context.userId, data: payload, last_edited_by: context.userId })
      .select("id")
      .single();
    if (!inserted.error) {
      await clearDraft(context.userId);
      await pushToAirtable(inserted.data.id);
      return inserted.data.id;
    }
    if (inserted.error.code === "23505") {
      const saved = await context.supabase
        .from("qualifications")
        .update({ data: payload, last_edited_by: context.userId })
        .eq("user_id", context.userId)
        .select("id")
        .single();
      if (!saved.error) {
        await clearDraft(context.userId);
        await pushToAirtable(saved.data.id);
        return saved.data.id;
      }
    }
    throw new Error("Couldn't save your qualification. Please try again.");
  });
export const listQualifications = createServerFn({ method: "POST" })
  .middleware([staff])
  .inputValidator((v: unknown) => qualificationFilters.parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { scopeClientIds } = await import("@/lib/company-scope.server");
    let query = supabaseAdmin
      .from("qualifications")
      .select(projection, { count: "exact" })
      .order("updated_at", { ascending: false })
      .order("id");
    // A company only sees the qualifications of its own clients and its own walk-ins.
    const linked = await scopeClientIds(context.scope);
    if (linked && context.scope.companyId) {
      const walkIns = `and(user_id.is.null,company_id.eq.${context.scope.companyId})`;
      query = query.or(linked.length ? `user_id.in.(${linked.join(",")}),${walkIns}` : walkIns);
    }
    const search = data.search
      .replace(/[^\p{L}\p{N}@+\s_.-]/gu, " ")
      .replace(/[_%]/g, " ")
      .trim();
    const conditions: string[] = [];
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
      conditions.push(
        `or(${["name", "last_name", "email", "phone"]
          .map((k) => `data->>${k}.ilike.%${search}%`)
          .concat(ids.length ? [`user_id.in.(${ids.join(",")})`] : [])
          .join(",")})`,
      );
    }
    if (data.type === "voucher") query = query.eq("data->>has_voucher", "true");
    if (data.type === "standard")
      conditions.push("or(data->>has_voucher.neq.true,data->>has_voucher.is.null)");
    if (conditions.length) query = query.or(`and(${conditions.join(",")})`);
    if (data.type === "walkin") query = query.is("user_id", null);
    if (data.dateFrom) query = query.gte("updated_at", `${data.dateFrom}T00:00:00Z`);
    if (data.dateTo) query = query.lte("updated_at", `${data.dateTo}T23:59:59.999Z`);
    // Filtros por pregunta del formulario (texto contiene, opción, rango de fechas o de números)
    const { qualField, splitRange } = await import("@/lib/qualification-list");
    for (const [key, value] of Object.entries(data.fields)) {
      const f = qualField(key);
      if (!f) continue;
      const column = `data->>${key}`;
      switch (f.field.type) {
        case "select":
          query = query.eq(column, value);
          break;
        case "multiselect":
          query = query.filter(`data->${key}`, "cs", JSON.stringify([value]));
          break;
        case "checkbox":
          query =
            value === "yes"
              ? query.eq(column, "true")
              : query.or(`${column}.is.null,${column}.neq.true`);
          break;
        case "date": {
          const { from, to } = splitRange(value);
          if (from) query = query.gte(column, from);
          if (to) query = query.lte(column, to);
          break;
        }
        case "number": {
          // data->campo (jsonb) compara como número
          const { from, to } = splitRange(value);
          if (from) query = query.gte(`data->${key}`, Number(from));
          if (to) query = query.lte(`data->${key}`, Number(to));
          break;
        }
        default: {
          const text =
            f.field.type === "phone"
              ? value.replace(/\D/g, "")
              : value
                  .replace(/[^\p{L}\p{N}@+\s_.'-]/gu, " ")
                  .replace(/[_%]/g, " ")
                  .trim();
          if (text) query = query.ilike(column, `%${text}%`);
        }
      }
    }
    const result = await query.range((data.page - 1) * 20, data.page * 20 - 1);
    if (result.error) throw new Error("Couldn't load qualifications.");
    const { clientCompanyNames } = await import("@/lib/company-scope.server");
    // Cuáles están vinculadas con Airtable (si la tabla aún no existe, simplemente no se marcan)
    const ids = (result.data ?? []).map((row) => row.id);
    const links = ids.length
      ? await supabaseAdmin
          .from("airtable_qualification_links")
          .select("qualification_id")
          .in("qualification_id", ids)
      : { data: [] as { qualification_id: string }[] };
    return {
      airtable: Object.fromEntries(
        (links.data ?? []).map((l) => [l.qualification_id, true]),
      ) as Record<string, boolean>,
      rows: result.data ?? [],
      total: result.count ?? 0,
      allCompanies: context.scope.platform && !context.scope.companyId,
      companyNames: await clientCompanyNames(
        context.scope,
        (result.data ?? []).map((row) => row.user_id),
      ),
    };
  });
export const getQualification = createServerFn({ method: "POST" })
  .middleware([staff])
  .inputValidator((v: unknown) => idInput.parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { clientInScope } = await import("@/lib/company-scope.server");
    const [result, owner] = await Promise.all([
      supabaseAdmin.from("qualifications").select(projection).eq("id", data.id).single(),
      supabaseAdmin
        .from("qualifications")
        .select("user_id,company_id")
        .eq("id", data.id)
        .maybeSingle(),
    ]);
    const visible =
      !context.scope.companyId ||
      (owner.data?.user_id
        ? await clientInScope(context.scope, owner.data.user_id)
        : owner.data?.company_id === context.scope.companyId);
    if (result.error || !owner.data || !visible) throw new Error("Qualification not found.");
    return result.data;
  });
export const listClientUsers = createServerFn({ method: "POST" })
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
export const checkUserQualification = createServerFn({ method: "POST" })
  .middleware([staff])
  .inputValidator((v: unknown) => z.object({ userId: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { assertClientInScope } = await import("@/lib/company-scope.server");
    await assertClientInScope(
      context.scope,
      data.userId,
      "The selected user is not one of your clients.",
    );
    const result = await supabaseAdmin
      .from("qualifications")
      .select("id")
      .eq("user_id", data.userId)
      .maybeSingle();
    if (result.error) throw new Error("Couldn't check this user's qualification.");
    return result.data?.id ?? null;
  });
export const createQualification = createServerFn({ method: "POST" })
  .middleware([staff])
  .inputValidator((v: unknown) => writeInput.parse(v))
  .handler(async ({ data, context }) => {
    const payload = validatedQualification(data.data, serverToday()) as Exclude<Json, null>;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("save_staff_qualification", {
      p_actor: context.userId,
      p_id: null as unknown as string,
      p_user_id: data.userId as unknown as string,
      p_data: payload,
      p_company: context.scope.companyId as unknown as string,
      p_confirm_overwrite: false,
    });
    if (result.error) throw new Error(result.error.message);
    const { auditPlatform } = await import("@/lib/company-scope.server");
    await auditPlatform(
      context.scope,
      context.userId,
      context.scope.companyId,
      "qualification.save",
      "qualification",
      result.data,
    );
    await clearDraft(data.userId);
    await pushToAirtable(result.data);
    return result.data;
  });
export const updateQualification = createServerFn({ method: "POST" })
  .middleware([staff])
  .inputValidator((v: unknown) =>
    writeInput.extend({ id: z.uuid(), confirmOverwrite: z.boolean() }).parse(v),
  )
  .handler(async ({ data, context }) => {
    const payload = validatedQualification(data.data, serverToday()) as Exclude<Json, null>;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("save_staff_qualification", {
      p_actor: context.userId,
      p_id: data.id,
      p_user_id: data.userId as unknown as string,
      p_data: payload,
      p_company: context.scope.companyId as unknown as string,
      p_confirm_overwrite: data.confirmOverwrite,
    });
    if (result.error) throw new Error(result.error.message);
    const { auditPlatform } = await import("@/lib/company-scope.server");
    await auditPlatform(
      context.scope,
      context.userId,
      context.scope.companyId,
      "qualification.save",
      "qualification",
      result.data,
    );
    await clearDraft(data.userId);
    await pushToAirtable(result.data);
    return result.data;
  });

// Sincronizar ahora con Airtable (solo JCM / Super Admin).
export const syncQualificationsNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { companyScope, isOperatorCompany } = await import("@/lib/company-scope.server");
    const scope = await companyScope(context.userId);
    if (!(scope.platform || (await isOperatorCompany(scope.companyId))))
      throw Object.assign(new Error("Only JCM can sync qualifications."), { statusCode: 403 });
    const { runQualificationsSync } = await import("@/lib/airtable-qualifications.server");
    return runQualificationsSync();
  });

// ---------- Progreso guardado (formulario sin terminar) ----------
const draftInput = z.object({
  data: qualificationDataInput,
  page: z.enum([
    "contact",
    "housing",
    "household",
    "employment",
    "background",
    "voucher",
    "showing",
  ]),
});
export type QualificationDraft = {
  data: Record<string, unknown>;
  page: z.infer<typeof draftInput>["page"];
  updated_at: string;
};
async function readDraft(userId: string): Promise<QualificationDraft | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const r = await supabaseAdmin
    .from("qualification_drafts")
    .select("data,page,updated_at")
    .eq("user_id", userId)
    .maybeSingle();
  // Si la tabla aún no existe (falta el SQL del paso 28), simplemente no hay progreso guardado.
  if (r.error || !r.data) return null;
  const data =
    r.data.data && typeof r.data.data === "object" && !Array.isArray(r.data.data)
      ? (r.data.data as Record<string, unknown>)
      : {};
  return {
    data,
    page: draftInput.shape.page.catch("contact").parse(r.data.page),
    updated_at: r.data.updated_at,
  };
}

// El cliente: su progreso guardado
export const getMyQualificationDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => readDraft(context.userId));

// El cliente: guarda su progreso mientras llena el formulario (automático)
export const saveMyQualificationDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => draftInput.parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const r = await supabaseAdmin.from("qualification_drafts").upsert(
      {
        user_id: context.userId,
        data: data.data as Exclude<Json, null>,
        page: data.page,
        updated_by: context.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (r.error) throw new Error("Couldn't save your progress.");
    return true;
  });

// Staff: progreso guardado de un cliente (al elegirlo en "Assign to user")
export const getClientQualificationDraft = createServerFn({ method: "POST" })
  .middleware([staff])
  .inputValidator((v: unknown) => z.object({ userId: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { assertClientInScope } = await import("@/lib/company-scope.server");
    await assertClientInScope(
      context.scope,
      data.userId,
      "The selected user is not one of your clients.",
    );
    return readDraft(data.userId);
  });
