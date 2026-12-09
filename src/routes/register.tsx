import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import PhoneInput from "react-phone-number-input";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { registerSchema } from "@/lib/auth-validation";
import { AuthForm, Field } from "@/components/site/AuthForm";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { safeShowingReturn } from "@/lib/showings";
import { useRedirectSignedIn } from "@/hooks/useRedirectSignedIn";
export const Route = createFileRoute("/register")({
  validateSearch: (s: Record<string, unknown>): { returnTo?: string } =>
    typeof s["returnTo"] === "string" ? { returnTo: safeShowingReturn(s["returnTo"]) } : {},
  head: () => ({
    meta: [
      { title: "Create account — JCM Realty Group" },
      { name: "description", content: "Create your rental account with JCM Realty Group." },
      { property: "og:title", content: "Create account — JCM Realty Group" },
      { property: "og:description", content: "Create your rental account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Register,
});
function Register() {
  const { returnTo } = Route.useSearch();
  const { checking } = useRedirectSignedIn(returnTo);
  const navigate = useNavigate();
  const [success, setSuccess] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", phone: "", password: "", confirm: "" },
  });
  async function submit(v: z.infer<typeof registerSchema>) {
    const { error } = await supabase.auth.signUp({
      email: v.email,
      password: v.password,
      options: { emailRedirectTo: window.location.origin, data: { name: v.name, phone: v.phone } },
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    setSuccess(true);
    timer.current = setTimeout(
      () => void navigate({ to: "/login", search: returnTo ? { returnTo } : {} }),
      2000,
    );
  }
  if (checking) return null;
  return (
    <AuthForm title="Create your account">
      {success ? (
        <p role="status">Check your email to confirm your account</p>
      ) : (
        <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
          <Field
            label="Full Name"
            registration={register("name")}
            error={errors.name?.message}
            autoComplete="name"
          />
          <Field
            label="Email"
            type="email"
            registration={register("email")}
            error={errors.email?.message}
            autoComplete="email"
          />
          <div className="space-y-2">
            <Label htmlFor="phone" className="text-sm font-bold text-muted-foreground">
              Phone
            </Label>
            <Controller
              name="phone"
              control={control}
              render={({ field }) => (
                <PhoneInput
                  id="phone"
                  defaultCountry="US"
                  international={false}
                  value={field.value}
                  onChange={(v) => field.onChange(v || "")}
                  onBlur={field.onBlur}
                  autoComplete="tel"
                />
              )}
            />
            {errors.phone && (
              <p className="text-xs text-destructive" role="alert">
                {errors.phone.message}
              </p>
            )}
          </div>
          <Field
            label="Password"
            type="password"
            registration={register("password")}
            error={errors.password?.message}
            autoComplete="new-password"
          />
          <Field
            label="Confirm Password"
            type="password"
            registration={register("confirm")}
            error={errors.confirm?.message}
            autoComplete="new-password"
          />
          <Button type="submit" size="xl" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Creating…" : "Create Account"}
          </Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          to="/login"
          search={returnTo ? { returnTo } : {}}
          className="font-semibold text-foreground underline"
        >
          Log in
        </Link>
      </p>
    </AuthForm>
  );
}
