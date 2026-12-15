import { createServerFn, createMiddleware } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { roleInput, userInput, type RoleInput, type UserInput } from "@/lib/access-validation";
import { roleSlug } from "@/lib/module-access";
import { NO_COMPANY_SELECTED } from "@/lib/company";

function moduleMiddleware(key: string) {
  return createMiddleware({ type: "function" })
    .middleware([requireSupabaseAuth])
    .server(async ({ context, next }) => {
      const { data, error } = await context.supabase.rpc("has_module", {
        _uid: context.userId,
        _module: key,
      });
      if (error || !data) throw Object.assign(new Error("Access denied"), { statusCode: 403 });
      const { companyScope } = await import("@/lib/company-scope.server");
      return next({ context: { scope: await companyScope(context.userId) } });
    });
}
export const requireModule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { moduleKey: string }) =>
    z.object({ moduleKey: z.string().min(1).max(100) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("has_module", {
      _uid: context.userId,
      _module: data.moduleKey,
    });
    if (result.error || !result.data)
      throw Object.assign(new Error("Access denied"), { statusCode: 403 });
    return true;
  });
export const getMyAdminAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [roles, modules] = await Promise.all([
      context.supabase.from("user_roles").select("role").eq("user_id", context.userId),
      context.supabase.rpc("my_modules"),
    ]);
    if (roles.error || modules.error) throw new Error("Couldn't verify access");
    return { roles: (roles.data ?? []).map((r) => r.role), modules: modules.data ?? [] };
  });
export const listAccessRoles = createServerFn({ method: "POST" })
  .middleware([moduleMiddleware("roles")])
  .handler(async ({ context }) => {
    const { accessCatalog } = await import("@/lib/access-data.server");
    return accessCatalog(context.scope);
  });
export const listAccessUsers = createServerFn({ method: "POST" })
  .middleware([moduleMiddleware("users")])
  .handler(async ({ context }) => {
    const { accessUsers } = await import("@/lib/access-data.server");
    return accessUsers(context.scope);
  });
export const saveAccessRole = createServerFn({ method: "POST" })
  .middleware([moduleMiddleware("roles")])
  .inputValidator((input: RoleInput) => roleInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Roles belong to one company: Super Admin picks it in the selector first.
    const companyId = context.scope.companyId;
    if (!companyId) throw new Error(NO_COMPANY_SELECTED);
    const admin = await context.supabase.rpc("is_admin", { _uid: context.userId });
    if (admin.error) throw new Error("Couldn't verify access");
    if (
      admin.data !== true &&
      data.active &&
      data.modules.some((key) => ["users", "roles", "properties", "categories"].includes(key))
    ) {
      const previous = await supabaseAdmin
        .from("company_roles")
        .select("is_active")
        .eq("company_id", companyId)
        .eq("slug", data.slug)
        .maybeSingle();
      if (previous.error) throw new Error(previous.error.message);
      if (!previous.data?.is_active)
        throw new Error("Only administrators can activate Users or Roles access");
    }
    const payload = {
      ...data,
      slug: data.create ? roleSlug(data.name) : data.slug,
      company: companyId,
    };
    const result = await supabaseAdmin.rpc("manage_access", {
      p_actor: context.userId,
      p_action: "save_role",
      p_data: payload,
    });
    if (result.error) throw new Error(result.error.message);
    return result.data;
  });
export const deleteAccessRole = createServerFn({ method: "POST" })
  .middleware([moduleMiddleware("roles")])
  .inputValidator((input: { slug: string }) =>
    z.object({ slug: z.string().regex(/^[a-z0-9_]+$/) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Quienes tienen el rol: al borrarlo pasan a ser clientes, y se quedan como clientes de
    // la compañía para que sigan apareciendo en Users y se les pueda asignar otro rol.
    const company = context.scope.companyId;
    const holders = company
      ? await supabaseAdmin
          .from("company_members")
          .select("user_id")
          .eq("company_id", company)
          .eq("role", data.slug)
      : { data: [] as { user_id: string }[] };
    const result = await supabaseAdmin.rpc("manage_access", {
      p_actor: context.userId,
      p_action: "delete_role",
      p_data: { ...data, company: context.scope.companyId },
    });
    if (result.error) throw new Error(result.error.message);
    const ids = (holders.data ?? []).map((h) => h.user_id);
    if (company && ids.length)
      await supabaseAdmin.from("company_clients").upsert(
        ids.map((client_id) => ({ company_id: company, client_id })),
        { onConflict: "company_id,client_id", ignoreDuplicates: true },
      );
    return result.data;
  });
export const saveAccessUser = createServerFn({ method: "POST" })
  .middleware([moduleMiddleware("users")])
  .inputValidator((input: UserInput) => userInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let id = data.id;
    const creating = !id;
    if (!id) {
      // Validate privilege changes before even creating an Auth account.
      // Super Admin is a platform role and is never assigned from the interface.
      if (data.roles.includes("super_admin"))
        throw new Error("Super Admin can only be assigned directly in the database");
      const admin = await context.supabase.rpc("is_admin", { _uid: context.userId });
      if (admin.error) throw new Error("Couldn't verify access");
      if (data.roles.includes("admin") && admin.data !== true)
        throw new Error("Only administrators can assign Admin");
      const staffRole = data.roles.some((role) => role !== "client");
      if (staffRole && !context.scope.companyId) throw new Error(NO_COMPANY_SELECTED);
      const created = await supabaseAdmin.auth.admin.createUser({
        email: data.email,
        password: data.password,
        email_confirm: true,
        user_metadata: { name: data.name, phone: data.phone },
      });
      if (created.error || !created.data.user)
        throw new Error(created.error?.message ?? "Couldn't create user");
      id = created.data.user.id;
    }
    const payload = {
      id,
      name: data.name,
      email: data.email,
      phone: data.phone,
      roles: data.roles,
      modules: data.modules,
      // The company is the caller's own (or Super Admin's selection), never a browser value.
      company: context.scope.companyId,
      created: creating,
    };
    // JCM (la compañía operadora) puede editar a cualquier cliente: si la persona no pertenece
    // a ninguna compañía (por ejemplo, quedó como cliente al borrar un rol), se vincula a JCM.
    const company = context.scope.companyId;
    if (!creating && id && company) {
      const [op, membership] = await Promise.all([
        supabaseAdmin.from("companies").select("is_operator").eq("id", company).maybeSingle(),
        supabaseAdmin.from("company_members").select("company_id").eq("user_id", id).limit(1),
      ]);
      if (op.data?.is_operator && !(membership.data ?? []).length)
        await supabaseAdmin
          .from("company_clients")
          .upsert([{ company_id: company, client_id: id }], {
            onConflict: "company_id,client_id",
            ignoreDuplicates: true,
          });
    }
    const validation = await supabaseAdmin.rpc("manage_access", {
      p_actor: context.userId,
      p_action: "validate_user",
      p_data: payload,
    });
    if (validation.error) {
      if (creating) {
        const cleanup = await supabaseAdmin.auth.admin.deleteUser(id);
        if (cleanup.error)
          throw new Error(
            `${validation.error.message}. Account cleanup failed; retry deletion from Users.`,
          );
      }
      throw new Error(validation.error.message);
    }
    const result = await supabaseAdmin.rpc("manage_access", {
      p_actor: context.userId,
      p_action: "save_user",
      p_data: payload,
    });
    if (result.error) {
      if (creating) {
        const cleanup = await supabaseAdmin.auth.admin.deleteUser(id);
        if (cleanup.error)
          throw new Error(
            `${result.error.message}. Account cleanup failed; retry deletion from Users.`,
          );
      }
      throw new Error(result.error.message);
    }
    if (!creating) {
      const updated = await supabaseAdmin.auth.admin.updateUserById(id, {
        email: data.email,
        user_metadata: { name: data.name, phone: data.phone },
      });
      if (updated.error)
        throw new Error(
          `Roles and profile saved, but sign-in email was not updated: ${updated.error.message}. Retry saving.`,
        );
    }
    return result.data;
  });
export const deleteAccessUser = createServerFn({ method: "POST" })
  .middleware([moduleMiddleware("users")])
  .inputValidator((input: { id: string }) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("manage_access", {
      p_actor: context.userId,
      p_action: "delete_user",
      p_data: data,
    });
    if (result.error) throw new Error(result.error.message);
    const removed = await supabaseAdmin.auth.admin.deleteUser(data.id);
    if (removed.error)
      throw new Error(
        `Profile and access removed, but account deletion failed: ${removed.error.message}. Retry deleting.`,
      );
    return true;
  });
