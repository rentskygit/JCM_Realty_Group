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
 const [valid, setValid] = useState<boolean | null>(null); const navigate = useNavigate();
 const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof passwordSchema>>({ resolver: zodResolver(passwordSchema) });
 useEffect(() => { let alive = true; async function check() {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const { data: { user } } = await supabase.auth.getUser();
  const { data: { session } } = await supabase.auth.getSession();
  let recovery = hash.get("type") === "recovery";
  if(session) { try { const payload = JSON.parse(atob(session.access_token.split(".")[1]?.replace(/-/g,"+").replace(/_/g,"/") || "")); recovery ||= (payload.amr || []).some((item: { method: string }) => item.method === "recovery"); } catch { /* invalid token */ } }
  if(alive) setValid(!!user && recovery);
 } void check(); return () => { alive = false; }; }, []);
 async function submit(v: z.infer<typeof passwordSchema>) { if(!valid) return; const { error } = await supabase.auth.updateUser({ password: v.password }); if(error) { toast.error(error.message); return; } toast.success("Password updated"); await supabase.auth.signOut(); await navigate({ to: "/login", replace: true }); }
 return <AuthForm title="Reset password">{valid === null ? <p role="status">Checking link…</p> : !valid ? <div><p role="alert">Invalid or expired link. Request a new one.</p><Link to="/forgot-password" className="mt-4 block underline">Request reset link</Link></div> : <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate><Field label="New Password" type="password" registration={register("password")} error={errors.password?.message} autoComplete="new-password" /><Field label="Confirm Password" type="password" registration={register("confirm")} error={errors.confirm?.message} autoComplete="new-password" /><Button type="submit" size="xl" className="w-full" disabled={isSubmitting}>{isSubmitting ? "Updating…" : "Update password"}</Button></form>}</AuthForm>;
}
