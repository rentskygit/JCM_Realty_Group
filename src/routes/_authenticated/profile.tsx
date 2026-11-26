import { createFileRoute } from "@tanstack/react-router";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useEffect } from "react";
import PhoneInput from "react-phone-number-input";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { profileSchema, passwordSchema } from "@/lib/auth-validation";
import { Field } from "@/components/site/AuthForm";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
const changeSchema = passwordSchema.extend({ current: z.string().min(1, "Current password is required") });
export const Route = createFileRoute("/_authenticated/profile")({ head: () => ({ meta: [{ title: "My profile — JCM Realty Group" }, { name: "description", content: "Manage your personal details and password." }, { property: "og:title", content: "My profile — JCM Realty Group" }, { property: "og:description", content: "Manage your rental account." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }), component: Profile });
function Profile() {
 const { user, profile, refreshProfile } = useAuth();
 const details = useForm<z.infer<typeof profileSchema>>({ resolver: zodResolver(profileSchema), defaultValues: { name: "", phone: "" } });
 const passwords = useForm<z.infer<typeof changeSchema>>({ resolver: zodResolver(changeSchema) });
 useEffect(() => { if(profile) details.reset({ name: profile.name || "", phone: profile.phone || "" }); }, [profile, details]);
 async function save(v: z.infer<typeof profileSchema>) { if(!user) return; const { data, error } = await supabase.from("profiles").update(v).eq("id", user.id).select("id").single(); if(error || !data) { toast.error(error?.message || "Couldn't save profile"); return; } await refreshProfile(); toast.success("Profile updated"); }
 async function change(v: z.infer<typeof changeSchema>) { if(!user?.email) return; const { error: verification } = await supabase.auth.signInWithPassword({ email: user.email, password: v.current }); if(verification) { passwords.setError("current", { message: "Incorrect current password" }); return; } const { error } = await supabase.auth.updateUser({ password: v.password, current_password: v.current }); if(error) toast.error(error.message); else { passwords.reset(); toast.success("Password updated"); } }
 return <div className="flex min-h-screen flex-col"><SiteHeader /><main className="mx-auto w-full max-w-xl flex-1 px-4 py-12"><h1 className="mb-8 text-3xl">My Profile</h1><form onSubmit={details.handleSubmit(save)} className="space-y-5" noValidate><Field label="Full Name" registration={details.register("name")} error={details.formState.errors.name?.message} /><div><Label className="text-muted-foreground">Email</Label><p className="mt-2 break-all">{user?.email}</p></div><div className="space-y-2"><Label htmlFor="profile-phone">Phone</Label><Controller name="phone" control={details.control} render={({ field }) => <PhoneInput id="profile-phone" defaultCountry="US" value={field.value} onChange={(v) => field.onChange(v || "")} onBlur={field.onBlur} />} />{details.formState.errors.phone && <p className="text-xs text-destructive">{details.formState.errors.phone.message}</p>}</div><Button disabled={details.formState.isSubmitting || !profile} type="submit">{details.formState.isSubmitting ? "Saving…" : "Save changes"}</Button></form><section className="mt-10 border-t border-border pt-8"><h2 className="mb-5 text-xl">Change password</h2><form onSubmit={passwords.handleSubmit(change)} className="space-y-4" noValidate><Field label="Current password" type="password" registration={passwords.register("current")} error={passwords.formState.errors.current?.message} autoComplete="current-password" /><Field label="New password" type="password" registration={passwords.register("password")} error={passwords.formState.errors.password?.message} autoComplete="new-password" /><Field label="Confirm new password" type="password" registration={passwords.register("confirm")} error={passwords.formState.errors.confirm?.message} autoComplete="new-password" /><Button disabled={passwords.formState.isSubmitting} type="submit">{passwords.formState.isSubmitting ? "Updating…" : "Update password"}</Button></form></section></main><SiteFooter /></div>;
}
