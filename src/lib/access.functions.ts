import { createServerFn, createMiddleware } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { roleInput, userInput, type RoleInput, type UserInput } from "@/lib/access-validation";
import { roleSlug } from "@/lib/module-access";

function moduleMiddleware(key: string) {
  return createMiddleware({ type: "function" })
    .middleware([requireSupabaseAuth])
    .server(async ({ context, next }) => {
      const { data, error } = await context.supabase.rpc("has_module", {
        _uid: context.userId,
        _module: key,
      });
      if (error || !data) throw Object.assign(new Error("Access denied"), { statusCode: 403 });
      return next();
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
  .handler(async () => {
    const { accessCatalog } = await import("@/lib/access-data.server");
    return accessCatalog();
  });
export const listAccessUsers = createServerFn({ method: "POST" })
  .middleware([moduleMiddleware("users")])
  .handler(async () => {
    const { accessUsers } = await import("@/lib/access-data.server");
    return accessUsers();
  });
export const saveAccessRole = createServerFn({ method: "POST" })
  .middleware([moduleMiddleware("roles")])
  .inputValidator((input: RoleInput) => roleInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const roles = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (roles.error) throw new Error("Couldn't verify access");
    if (
      !(roles.data ?? []).some((r) => ["admin", "super_admin"].includes(r.role)) &&
      data.active &&
      data.modules.some((key) => ["users", "roles", "properties", "categories"].includes(key))
    ) {
      const previous = await supabaseAdmin
        .from("roles")
        .select("is_active")
        .eq("slug", data.slug)
        .maybeSingle();
      if (previous.error) throw new Error(previous.error.message);
      if (!previous.data?.is_active)
        throw new Error("Only administrators can activate Users or Roles access");
    }
    const payload = { ...data, slug: data.create ? roleSlug(data.name) : data.slug };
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
    const result = await supabaseAdmin.rpc("manage_access", {
      p_actor: context.userId,
      p_action: "delete_role",
      p_data: data,
    });
    if (result.error) throw new Error(result.error.message);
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
      const { data: actorRoles, error: actorError } = await context.supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", context.userId);
      if (actorError) throw new Error("Couldn't verify access");
      const roles = (actorRoles ?? []).map((row) => row.role);
      if (data.roles.includes("super_admin") && !roles.includes("super_admin"))
        throw new Error("Only a Super Admin can assign Super Admin");
      if (data.roles.includes("admin") && !roles.some((r) => r === "admin" || r === "super_admin"))
        throw new Error("Only administrators can assign Admin");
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
    };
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
