import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import PhoneInput from "react-phone-number-input";
import { format } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { ApplicationDocuments } from "@/components/applications/ApplicationDocuments";
import {
  personalInformationSchema,
  currentPasswordSchema,
  accountEmailError,
} from "@/lib/profile-account";
import { passwordSchema } from "@/lib/auth-validation";
import { savePersonalProfile } from "@/lib/profile.functions";
import { myQualificationQuery } from "@/lib/qualifications-query";
import { roleLabel } from "@/lib/clients";
import { Field } from "@/components/site/AuthForm";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
const changeSchema = passwordSchema.extend({
  current: z.string().min(1, "Current password is required").max(128),
});
export function ProfilePage() {
  const { user, profile, refreshProfile, isSuperAdmin } = useAuth();
  const { data: qualification } = useSuspenseQuery(myQualificationQuery);
  const saveProfile = useServerFn(savePersonalProfile);
  const [emailDialog, setEmailDialog] = useState(false);
  const [requestedEmail, setRequestedEmail] = useState("");
  const [pendingBusy, setPendingBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const initialized = useRef<string | null>(null);
  const refresh = useRef(refreshProfile);
  refresh.current = refreshProfile;
  const details = useForm<z.infer<typeof personalInformationSchema>>({
    resolver: zodResolver(personalInformationSchema),
    defaultValues: { name: "", email: "", phone: "" },
  });
  const passwords = useForm<z.infer<typeof changeSchema>>({ resolver: zodResolver(changeSchema) });
  const verification = useForm<z.infer<typeof currentPasswordSchema>>({
    resolver: zodResolver(currentPasswordSchema),
    defaultValues: { current: "" },
  });
  useEffect(() => {
    let alive = true;
    void supabase.auth.refreshSession().then(async (result) => {
      if (alive && !result.error) await refresh.current();
    });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (profile && user && initialized.current !== user.id) {
      details.reset({
        name: profile.name ?? "",
        phone: profile.phone ?? "",
        email: user.email ?? "",
      });
      initialized.current = user.id;
    }
  }, [profile, user, details]);
  const lastEmail = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (user?.email && lastEmail.current && lastEmail.current !== user.email) {
      details.setValue("email", user.email);
      setNotice("Your email has been updated.");
    }
    lastEmail.current = user?.email;
  }, [user?.email, details]);
  async function save(v: z.infer<typeof personalInformationSchema>) {
    if (!user || !profile) return;
    try {
      await saveProfile({ data: { name: v.name, phone: v.phone } });
      const metadata = await supabase.auth.updateUser({ data: { name: v.name, phone: v.phone } });
      if (metadata.error) {
        toast.error(
          "Personal information saved, but account details could not be updated. Please save again.",
        );
        return;
      }
      await refreshProfile();
      toast.success("Personal information updated");
      if (v.email.toLowerCase() !== user.email?.toLowerCase()) {
        setRequestedEmail(v.email);
        verification.reset({ current: "" });
        setEmailDialog(true);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save your profile.");
    }
  }
  async function requestEmail(v: z.infer<typeof currentPasswordSchema>) {
    if (!user?.email) return;
    const valid = personalInformationSchema.shape.email.safeParse(requestedEmail);
    if (!valid.success) {
      verification.setError("root", { message: "Enter a valid email address." });
      return;
    }
    const checked = await supabase.auth.signInWithPassword({
      email: user.email,
      password: v.current,
    });
    if (checked.error) {
      verification.setError("current", { message: "Incorrect current password" });
      return;
    }
    const result = await supabase.auth.updateUser(
      { email: valid.data },
      { emailRedirectTo: `${window.location.origin}/profile` },
    );
    if (result.error) {
      verification.setError("root", { message: accountEmailError(result.error) });
      return;
    }
    setEmailDialog(false);
    verification.reset();
    setNotice(
      "We sent a confirmation link to your new email. The change will apply after you confirm it. If secure email change is enabled, a confirmation email is also sent to your current address.",
    );
    await refreshProfile();
  }
  async function pendingAction(cancel: boolean) {
    if (!user?.email || !user.new_email) return;
    setPendingBusy(true);
    try {
      const email = personalInformationSchema.shape.email.parse(
        cancel ? user.email : user.new_email,
      );
      const result = cancel
        ? await supabase.auth.updateUser(
            { email },
            { emailRedirectTo: `${window.location.origin}/profile` },
          )
        : await supabase.auth.resend({
            type: "email_change",
            email,
            options: { emailRedirectTo: `${window.location.origin}/profile` },
          });
      if (result.error) {
        toast.error(accountEmailError(result.error));
        return;
      }
      setNotice(cancel ? "Pending email change cancelled." : "Confirmation email resent.");
      await refreshProfile();
    } catch {
      toast.error("Could not update the pending email change.");
    } finally {
      setPendingBusy(false);
    }
  }
  async function change(v: z.infer<typeof changeSchema>) {
    if (!user?.email) return;
    const { error: check } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: v.current,
    });
    if (check) {
      passwords.setError("current", { message: "Incorrect current password" });
      return;
    }
    const { error } = await supabase.auth.updateUser({
      password: v.password,
      current_password: v.current,
    });
    if (error) toast.error("Could not change your password. Please try again.");
    else {
      passwords.reset();
      toast.success("Password updated");
    }
  }
  const roles = (profile?.role ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  const created = user?.created_at ? new Date(user.created_at) : null;
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-8">
        <h1 className="mb-8 text-3xl">My Profile</h1>
        <div className="space-y-6">
          <section className="rounded-lg border border-border bg-card p-5 sm:p-8">
            <h2 className="mb-6 text-xl">Personal information</h2>
            <form noValidate onSubmit={details.handleSubmit(save)} className="space-y-5">
              <Field
                label="Full name"
                registration={details.register("name")}
                error={details.formState.errors.name?.message}
                maxLength={100}
              />
              <Field
                label="Email"
                type="email"
                registration={details.register("email")}
                error={details.formState.errors.email?.message}
                maxLength={255}
              />
              {user?.new_email && (
                <div className="rounded-md border border-warning-border bg-warning p-4 text-sm text-warning-foreground">
                  <p className="break-all">Pending change to: {user.new_email}</p>
                  <div className="mt-3 flex flex-wrap gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={pendingBusy}
                      onClick={() => void pendingAction(false)}
                    >
                      Resend confirmation
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={pendingBusy}
                      onClick={() => void pendingAction(true)}
                    >
                      Cancel change
                    </Button>
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="profile-phone">Phone</Label>
                <Controller
                  name="phone"
                  control={details.control}
                  render={({ field }) => (
                    <PhoneInput
                      id="profile-phone"
                      defaultCountry="US"
                      value={field.value}
                      onChange={(v) => field.onChange(v ?? "")}
                      onBlur={field.onBlur}
                      aria-invalid={Boolean(details.formState.errors.phone)}
                    />
                  )}
                />
                {details.formState.errors.phone && (
                  <p role="alert" className="text-sm text-destructive">
                    {details.formState.errors.phone.message}
                  </p>
                )}
              </div>
              {notice && (
                <p role="status" className="text-sm leading-6 text-muted-foreground">
                  {notice}
                </p>
              )}
              <Button type="submit" disabled={details.formState.isSubmitting || !profile}>
                {details.formState.isSubmitting ? "Saving…" : "Save changes"}
              </Button>
            </form>
          </section>
          <section className="rounded-lg border border-border bg-card p-5 sm:p-8">
            <h2 className="mb-6 text-xl">Change password</h2>
            <form noValidate onSubmit={passwords.handleSubmit(change)} className="space-y-5">
              <Field
                label="Current password"
                type="password"
                registration={passwords.register("current")}
                error={passwords.formState.errors.current?.message}
                autoComplete="current-password"
                maxLength={128}
              />
              <Field
                label="New password"
                type="password"
                registration={passwords.register("password")}
                error={passwords.formState.errors.password?.message}
                autoComplete="new-password"
                maxLength={128}
              />
              <Field
                label="Confirm new password"
                type="password"
                registration={passwords.register("confirm")}
                error={passwords.formState.errors.confirm?.message}
                autoComplete="new-password"
                maxLength={128}
              />
              <Button disabled={passwords.formState.isSubmitting} type="submit">
                {passwords.formState.isSubmitting ? "Updating…" : "Update password"}
              </Button>
            </form>
          </section>
          <section className="rounded-lg border border-border bg-card p-5 sm:p-8">
            <h2 className="mb-6 text-xl">Account</h2>
            <dl className="space-y-5">
              <div>
                <dt className="mb-2 text-sm text-muted-foreground">Roles</dt>
                <dd className="flex flex-wrap gap-2">
                  {roles
                    .filter((r) => r !== "super_admin")
                    .map((r) => (
                      <Badge key={r} variant="outline">
                        {roleLabel(r)}
                      </Badge>
                    ))}
                  {isSuperAdmin && <Badge>Super Admin</Badge>}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Member since</dt>
                <dd className="mt-1">
                  {created && !Number.isNaN(created.getTime())
                    ? format(created, "MMMM d, yyyy")
                    : "—"}
                </dd>
              </div>
              {roles.includes("client") && (
                <div>
                  <dt className="text-sm text-muted-foreground">Qualification</dt>
                  <dd className="mt-1">
                    <Link to="/qualifications" className="underline underline-offset-4">
                      {qualification
                        ? "Complete — View qualification"
                        : "Not completed — Start qualification"}
                    </Link>
                  </dd>
                </div>
              )}
            </dl>
          </section>
          {user && <ApplicationDocuments userId={user.id} title="My documents" />}
        </div>
        <Dialog
          open={emailDialog}
          onOpenChange={(open) => {
            if (!verification.formState.isSubmitting) {
              setEmailDialog(open);
              if (!open) verification.reset();
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirm email change</DialogTitle>
              <DialogDescription className="break-all">
                Enter your current password to change your email to {requestedEmail}.
              </DialogDescription>
            </DialogHeader>
            <form
              noValidate
              onSubmit={verification.handleSubmit(requestEmail)}
              className="space-y-5"
            >
              <Field
                label="Current password"
                type="password"
                id="email-current-password"
                registration={verification.register("current")}
                error={verification.formState.errors.current?.message}
                autoComplete="current-password"
                maxLength={128}
              />
              {verification.formState.errors.root && (
                <p role="alert" className="text-sm text-destructive">
                  {verification.formState.errors.root.message}
                </p>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={verification.formState.isSubmitting}
                  onClick={() => {
                    setEmailDialog(false);
                    verification.reset();
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={verification.formState.isSubmitting}>
                  {verification.formState.isSubmitting ? "Confirming…" : "Confirm email change"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </main>
      <SiteFooter />
    </div>
  );
}
