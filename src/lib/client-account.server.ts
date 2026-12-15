// Cuentas de clientes creadas desde Airtable: código de verificación por email,
// activación (datos + contraseña nueva) e inicio de sesión con teléfono.
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isPhoneEmail, normalizeEmail, pushLeadForUser } from "@/lib/airtable-leads.server";

const CODE_MINUTES = 15;
const MAX_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 5;

export type AccountRow = {
  user_id: string;
  pending: boolean;
  placeholder_email: boolean;
  login_phone: string | null;
  code_hash: string | null;
  code_email: string | null;
  code_expires_at: string | null;
  code_attempts: number;
  codes_sent: number;
  codes_window_start: string | null;
};

export function fail(message: string, statusCode = 400): never {
  throw Object.assign(new Error(message), { statusCode });
}

async function hashCode(userId: string, code: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${userId}:${code}`),
  );
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function readAccount(userId: string) {
  const r = await supabaseAdmin
    .from("client_accounts")
    .select(
      "user_id,pending,placeholder_email,login_phone,code_hash,code_email,code_expires_at,code_attempts,codes_sent,codes_window_start",
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (r.error) fail("Account activation isn't set up yet. Please contact JCM Realty Group.", 500);
  return (r.data as AccountRow | null) ?? null;
}

// Usuario (cliente) por email; null si no existe.
export async function userIdByEmail(email: string) {
  const r = await supabaseAdmin.from("profiles").select("id").ilike("email", email).limit(1);
  return r.data?.[0]?.id ?? null;
}

async function sendEmail(to: string, subject: string, html: string) {
  const key = process.env["RESEND_API_KEY"];
  if (!key)
    fail("Email sending isn't configured (RESEND_API_KEY). Please contact JCM Realty Group.", 500);
  const from = process.env["RESEND_FROM"] || "JCM Realty Group <no-reply@jcmrealtygroup.com>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });
  if (!response.ok) {
    console.error(
      "[account] email failed:",
      response.status,
      await response.text().catch(() => ""),
    );
    fail("We couldn't send the email. Please try again in a few minutes.", 502);
  }
}

// Genera y envía un código de 6 dígitos al email indicado.
export async function sendCode(account: AccountRow, email: string) {
  const now = Date.now();
  const windowStart = account.codes_window_start ? Date.parse(account.codes_window_start) : 0;
  const inWindow = now - windowStart < 60 * 60 * 1000;
  if (inWindow && account.codes_sent >= MAX_CODES_PER_HOUR)
    fail("Too many codes requested. Please wait an hour and try again.", 429);
  const random = new Uint32Array(1);
  crypto.getRandomValues(random);
  const code = String(random[0]! % 1_000_000).padStart(6, "0");
  const saved = await supabaseAdmin
    .from("client_accounts")
    .update({
      code_hash: await hashCode(account.user_id, code),
      code_email: email,
      code_expires_at: new Date(now + CODE_MINUTES * 60 * 1000).toISOString(),
      code_attempts: 0,
      codes_sent: inWindow ? account.codes_sent + 1 : 1,
      codes_window_start: inWindow ? account.codes_window_start : new Date(now).toISOString(),
    })
    .eq("user_id", account.user_id);
  if (saved.error) fail("We couldn't create the code. Please try again.", 500);
  await sendEmail(
    email,
    `${code} is your JCM Realty Group verification code`,
    `<div style="font-family:Arial,sans-serif;font-size:16px;color:#1f2937">
      <p>Hi,</p>
      <p>Use this code to confirm your email and finish setting up your JCM Realty Group account:</p>
      <p style="font-size:32px;font-weight:bold;letter-spacing:6px">${code}</p>
      <p>The code expires in ${CODE_MINUTES} minutes. If you didn't request it, you can ignore this email.</p>
      <p>JCM Realty Group</p>
    </div>`,
  );
}

// Comprueba el código (máximo 5 intentos, vence a los 15 minutos).
export async function checkCode(account: AccountRow, code: string) {
  if (!account.code_hash || !account.code_expires_at || !account.code_email)
    fail("Request a verification code first.");
  if (Date.parse(account.code_expires_at) < Date.now())
    fail("The code expired. Request a new one.");
  if (account.code_attempts >= MAX_ATTEMPTS) fail("Too many wrong attempts. Request a new code.");
  const ok = (await hashCode(account.user_id, code.trim())) === account.code_hash;
  if (!ok) {
    await supabaseAdmin
      .from("client_accounts")
      .update({ code_attempts: account.code_attempts + 1 })
      .eq("user_id", account.user_id);
    fail("The code is not correct.");
  }
  return account.code_email;
}

// Guarda los datos nuevos, la contraseña y deja la cuenta activa.
export async function activate(
  userId: string,
  email: string,
  data: { name: string; phone: string; password: string },
) {
  const clean = normalizeEmail(email);
  if (!clean || isPhoneEmail(clean)) fail("Enter a valid email.");
  const owner = await userIdByEmail(clean);
  if (owner && owner !== userId) fail("That email is already used by another account.");
  const updated = await supabaseAdmin.auth.admin.updateUserById(userId, {
    email: clean,
    email_confirm: true,
    password: data.password,
    user_metadata: { name: data.name, phone: data.phone },
  });
  if (updated.error) fail(updated.error.message);
  const profile = await supabaseAdmin
    .from("profiles")
    .update({ name: data.name, email: clean, phone: data.phone })
    .eq("id", userId);
  if (profile.error) fail("We couldn't save your information. Please try again.", 500);
  // El teléfono también sirve para entrar, si nadie más lo usa.
  const phoneTaken = await supabaseAdmin
    .from("client_accounts")
    .select("user_id")
    .eq("login_phone", data.phone)
    .neq("user_id", userId)
    .limit(1);
  await supabaseAdmin
    .from("client_accounts")
    .update({
      pending: false,
      placeholder_email: false,
      activated_at: new Date().toISOString(),
      code_hash: null,
      code_email: null,
      code_expires_at: null,
      code_attempts: 0,
      ...(phoneTaken.data?.length ? {} : { login_phone: data.phone }),
    })
    .eq("user_id", userId);
  try {
    await pushLeadForUser(userId);
  } catch (error) {
    console.error("[account] lead update failed:", error instanceof Error ? error.message : error);
  }
  return clean;
}

// Inicia sesión con teléfono + contraseña (sin revelar el email de la cuenta).
export async function signInWithPhone(phone: string, password: string) {
  const invalid = () => fail("Invalid phone number or password", 401);
  // Cuentas que entran con teléfono: las creadas desde Airtable (login_phone) y cualquier
  // cuenta que tenga ese teléfono en su perfil (registradas en la web).
  const [accounts, profiles] = await Promise.all([
    supabaseAdmin.from("client_accounts").select("user_id").eq("login_phone", phone).limit(5),
    supabaseAdmin.from("profiles").select("id,email").eq("phone", phone).limit(5),
  ]);
  const emails = new Map<string, string>();
  for (const p of profiles.data ?? []) if (p.email) emails.set(p.id, p.email);
  const missing = (accounts.data ?? []).map((a) => a.user_id).filter((id) => !emails.has(id));
  if (missing.length) {
    const extra = await supabaseAdmin.from("profiles").select("id,email").in("id", missing);
    for (const p of extra.data ?? []) if (p.email) emails.set(p.id, p.email);
  }
  if (!emails.size) invalid();
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) fail("Sign in is not available right now.", 500);
  const isNewKey = key.startsWith("sb_publishable_");
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (isNewKey && headers.get("Authorization") === `Bearer ${key}`)
          headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
  // Si varias cuentas comparten el teléfono, entra la que tenga esa contraseña.
  for (const email of [...emails.values()].slice(0, 5)) {
    const result = await client.auth.signInWithPassword({ email, password });
    if (!result.error && result.data.session)
      return {
        access_token: result.data.session.access_token,
        refresh_token: result.data.session.refresh_token,
      };
  }
  return invalid();
}
