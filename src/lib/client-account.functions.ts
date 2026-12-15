import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const password = z
  .string()
  .min(8, "Password must have at least 8 characters")
  .max(128)
  .refine((v) => v !== "looking_home", "Choose a new password, different from the default one");
const details = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(100),
  phone: z.string().regex(/^\+[1-9]\d{6,14}$/, "Enter a valid phone number"),
  password,
});
const code = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6-digit code");
const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email").max(254));

// ---------- Con sesión: primer ingreso de una cuenta creada desde Airtable ----------
export const getActivationStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const account = await supabaseAdmin
      .from("client_accounts")
      .select("pending,placeholder_email")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (account.error || !account.data?.pending) return { pending: false as const };
    const profile = await supabaseAdmin
      .from("profiles")
      .select("name,email,phone")
      .eq("id", context.userId)
      .maybeSingle();
    return {
      pending: true as const,
      email: account.data.placeholder_email ? "" : (profile.data?.email ?? ""),
      name: profile.data?.name && !profile.data.name.includes("@") ? profile.data.name : "",
      phone: profile.data?.phone ?? "",
    };
  });

export const sendActivationCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ email }).parse(v))
  .handler(async ({ context, data }) => {
    const { readAccount, sendCode, userIdByEmail, fail } =
      await import("@/lib/client-account.server");
    const account = await readAccount(context.userId);
    if (!account?.pending) fail("Your account is already active.");
    const owner = await userIdByEmail(data.email);
    if (owner && owner !== context.userId) fail("That email is already used by another account.");
    await sendCode(account!, data.email);
    return true;
  });

export const activateAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => details.extend({ code }).parse(v))
  .handler(async ({ context, data }) => {
    const { readAccount, checkCode, activate, fail } = await import("@/lib/client-account.server");
    const account = await readAccount(context.userId);
    if (!account?.pending) fail("Your account is already active.");
    const verified = await checkCode(account!, data.code);
    const savedEmail = await activate(context.userId, verified!, data);
    return { email: savedEmail };
  });

// ---------- Sin sesión: registrarse con un email que ya existe (cuenta de Airtable) ----------
export const checkRegisterEmail = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => z.object({ email }).parse(v))
  .handler(async ({ data }) => {
    const { userIdByEmail } = await import("@/lib/client-account.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = await userIdByEmail(data.email);
    if (!userId) return { status: "new" as const };
    const account = await supabaseAdmin
      .from("client_accounts")
      .select("pending")
      .eq("user_id", userId)
      .maybeSingle();
    return { status: account.data?.pending ? ("claimable" as const) : ("taken" as const) };
  });

export const startClaim = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => z.object({ email }).parse(v))
  .handler(async ({ data }) => {
    const { readAccount, sendCode, userIdByEmail, fail } =
      await import("@/lib/client-account.server");
    const userId = await userIdByEmail(data.email);
    const account = userId ? await readAccount(userId) : null;
    if (!account?.pending) fail("This email can't be used to create an account. Try signing in.");
    await sendCode(account!, data.email);
    return true;
  });

export const completeClaim = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => details.extend({ email, code }).parse(v))
  .handler(async ({ data }) => {
    const { readAccount, checkCode, activate, userIdByEmail, fail } =
      await import("@/lib/client-account.server");
    const userId = await userIdByEmail(data.email);
    const account = userId ? await readAccount(userId) : null;
    if (!account?.pending) fail("This account is already active. Try signing in.");
    const verified = await checkCode(account!, data.code);
    if (verified !== data.email) fail("The code was sent to a different email.");
    await activate(userId!, data.email, data);
    return true;
  });

// ---------- Iniciar sesión con teléfono ----------
export const phoneSignIn = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) =>
    z
      .object({
        // Cualquier formato: el servidor compara solo los dígitos
        phone: z
          .string()
          .trim()
          .max(40)
          .refine((v) => v.replace(/\D/g, "").length >= 7, "Enter a valid phone number"),
        password: z.string().min(1).max(128),
      })
      .parse(v),
  )
  .handler(async ({ data }) => {
    const { signInWithPhone } = await import("@/lib/client-account.server");
    return signInWithPhone(data.phone, data.password);
  });

// ---------- JCM / Super Admin: sincronizar leads ahora ----------
export const syncLeadsNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { companyScope, isOperatorCompany } = await import("@/lib/company-scope.server");
    const scope = await companyScope(context.userId);
    if (!(scope.platform || (await isOperatorCompany(scope.companyId))))
      throw Object.assign(new Error("Only JCM can sync leads."), { statusCode: 403 });
    const { runLeadsSync } = await import("@/lib/airtable-leads.server");
    return runLeadsSync();
  });
