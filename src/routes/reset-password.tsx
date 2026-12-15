import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { passwordSchema } from "@/lib/auth-validation";
import { AuthForm, Field } from "@/components/site/AuthForm";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/reset-password")({ head: () => ({ meta: [{ title: "Reset password — JCM Realty Group" }, { name: "description", content: "Set a new password for your account." }, { property: "og:title", content: "Reset password — JCM Realty Group" }, { property: "og:description", content: "Secure your rental account." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }), component: Reset });
function Reset() {
 const [valid, setValid] = useState<boolean | null>(null); const [problem, setProblem] = useState<string | null>(null); const navigate = useNavigate();
 const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof passwordSchema>>({ resolver: zodResolver(passwordSchema) });
 // El enlace del correo trae los datos en la URL. Supabase los procesa y los borra apenas carga la página,
 // así que se leen de la copia que guarda __root.tsx antes de que eso pase (window.__jcmAuthUrl).
 useEffect(() => { let alive = true;
  const saved = (window as unknown as { __jcmAuthUrl?: { hash: string; search: string } }).__jcmAuthUrl;
  const hash = new URLSearchParams((saved?.hash ?? window.location.hash).replace(/^#/, ""));
  const search = new URLSearchParams(saved?.search ?? window.location.search);
  const linkError = hash.get("error_description") ?? search.get("error_description");
  const fromLink = hash.get("type") === "recovery" || search.get("type") === "recovery";
  const finish = (ok: boolean, message?: string) => { if (!alive) return; setValid(ok); if (message) setProblem(message); };
  // Supabase avisa con este evento cuando la sesión viene de un enlace de recuperación
  const { data: sub } = supabase.auth.onAuthStateChange((event) => { if (event === "PASSWORD_RECOVERY") finish(true); });
  async function check() {
   if (linkError) return finish(false, linkError.replace(/\+/g, " "));
   const code = search.get("code");
   if (code) { const { error } = await supabase.auth.exchangeCodeForSession(code); if (error) return finish(false, error.message); return finish(true); }
   const tokenHash = search.get("token_hash");
   if (tokenHash) { const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" }); if (error) return finish(false, error.message); return finish(true); }
   const { data: { session } } = await supabase.auth.getSession();
   let recovery = fromLink && Boolean(session);
   if (session) { try { const payload = JSON.parse(atob(session.access_token.split(".")[1]?.replace(/-/g, "+").replace(/_/g, "/") || "")); recovery ||= (payload.amr || []).some((item: { method: string }) => item.method === "recovery" || item.method === "otp"); } catch { /* invalid token */ } }
   // Puede tardar un instante en llegar el evento: se espera un poco antes de decir que no sirve.
   if (recovery) return finish(true);
   setTimeout(() => setValid((v) => v ?? false), 2500);
  }
  void check(); return () => { alive = false; sub.subscription.unsubscribe(); }; }, []);
 async function submit(v: z.infer<typeof passwordSchema>) { if(!valid) return; const { error } = await supabase.auth.updateUser({ password: v.password }); if(error) { toast.error(error.message); return; } toast.success("Password updated"); await supabase.auth.signOut(); await navigate({ to: "/login", replace: true }); }
 return <AuthForm title="Reset password">{valid === null ? <p role="status">Checking link…</p> : !valid ? <div><p role="alert">Invalid or expired link. Request a new one.</p>{problem && <p className="mt-2 text-sm text-muted-foreground">{problem}</p>}<p className="mt-2 text-sm text-muted-foreground">Open the newest email and use its link only once, in the same browser where you requested it.</p><Link to="/forgot-password" className="mt-4 block underline">Request reset link</Link></div> : <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate><Field label="New Password" type="password" registration={register("password")} error={errors.password?.message} autoComplete="new-password" /><Field label="Confirm Password" type="password" registration={register("confirm")} error={errors.confirm?.message} autoComplete="new-password" /><Button type="submit" size="xl" className="w-full" disabled={isSubmitting}>{isSubmitting ? "Updating…" : "Update password"}</Button></form>}</AuthForm>;
}
