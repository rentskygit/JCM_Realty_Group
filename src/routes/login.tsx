import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { loginSchema } from "@/lib/auth-validation";
import { AuthForm, Field } from "@/components/site/AuthForm";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/login")({ head: () => ({ meta: [{ title: "Log in — JCM Realty Group" }, { name: "description", content: "Log in to your JCM Realty Group account." }, { property: "og:title", content: "Log in — JCM Realty Group" }, { property: "og:description", content: "Access your rental account." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }), component: Login });
function Login() {
 const navigate = useNavigate();
 const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema) });
 async function submit(v: z.infer<typeof loginSchema>) { const { error } = await supabase.auth.signInWithPassword(v); if(error) { toast.error("Invalid email or password"); return; } await navigate({ to: "/dashboard" }); }
 return <AuthForm title="Welcome back"><form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate><Field label="Email" type="email" registration={register("email")} error={errors.email?.message} autoComplete="email" /><Field label="Password" type="password" registration={register("password")} error={errors.password?.message} autoComplete="current-password" /><Link to="/forgot-password" className="block text-right text-sm underline">Forgot password?</Link><Button type="submit" size="xl" className="w-full" disabled={isSubmitting}>{isSubmitting ? "Logging in…" : "Log in"}</Button></form><p className="mt-6 text-center text-sm text-muted-foreground">Don't have an account? <Link to="/register" className="font-semibold text-foreground underline">Sign up</Link></p></AuthForm>;
}
