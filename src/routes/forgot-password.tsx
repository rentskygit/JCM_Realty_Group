import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { emailSchema } from "@/lib/auth-validation";
import { AuthForm, Field } from "@/components/site/AuthForm";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/forgot-password")({ head: () => ({ meta: [{ title: "Forgot password — JCM Realty Group" }, { name: "description", content: "Request a password reset link." }, { property: "og:title", content: "Forgot password — JCM Realty Group" }, { property: "og:description", content: "Recover your rental account." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }), component: Forgot });
function Forgot() {
 const [success, setSuccess] = useState(false);
 const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof emailSchema>>({ resolver: zodResolver(emailSchema) });
 async function submit(v: z.infer<typeof emailSchema>) { const { error } = await supabase.auth.resetPasswordForEmail(v.email, { redirectTo: `${window.location.origin}/reset-password` }); if(error) toast.error(error.message); else setSuccess(true); }
 return <AuthForm title="Forgot password?">{success ? <p role="status">If an account exists with that email, you'll receive a link to reset your password.</p> : <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate><Field label="Email" type="email" registration={register("email")} error={errors.email?.message} autoComplete="email" /><Button type="submit" size="xl" className="w-full" disabled={isSubmitting}>{isSubmitting ? "Sending…" : "Send reset link"}</Button></form>}<Link to="/login" className="mt-6 block text-center text-sm underline">Back to login</Link></AuthForm>;
}
