import { createFileRoute, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { loginIdentifierSchema } from "@/lib/auth-validation";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { phoneSignIn } from "@/lib/client-account.functions";
import { AuthForm, Field } from "@/components/site/AuthForm";
import { Button } from "@/components/ui/button";
import { safeShowingReturn } from "@/lib/showings";
import { useRedirectSignedIn } from "@/hooks/useRedirectSignedIn";
import { markSessionActivity } from "@/hooks/useAuth";
export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>): { returnTo?: string } =>
    typeof s["returnTo"] === "string" ? { returnTo: safeShowingReturn(s["returnTo"]) } : {},
  head: () => ({
    meta: [
      { title: "Log in — JCM Realty Group" },
      { name: "description", content: "Log in to your JCM Realty Group account." },
      { property: "og:title", content: "Log in — JCM Realty Group" },
      { property: "og:description", content: "Access your rental account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Login,
});
function Login() {
  const { returnTo } = Route.useSearch();
  const { checking } = useRedirectSignedIn(returnTo);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof loginIdentifierSchema>>({
    resolver: zodResolver(loginIdentifierSchema),
  });
  async function submit(v: z.infer<typeof loginIdentifierSchema>) {
    if (v.identifier.includes("@")) {
      const { error } = await supabase.auth.signInWithPassword({
        email: v.identifier.toLowerCase(),
        password: v.password,
      });
      if (error) {
        toast.error("Invalid email or password");
        return;
      }
    } else {
      // Teléfono: el servidor busca la cuenta y devuelve la sesión.
      // Cualquier formato ("617 555-0201", "(617) 555-0201", "6175550201", "+1 …"):
      // el servidor compara solo los dígitos.
      const digits = v.identifier.replace(/\D/g, "");
      if (digits.length < 7) {
        toast.error("Enter a valid phone number");
        return;
      }
      const parsed = parsePhoneNumberFromString(v.identifier, "US");
      const phone = parsed?.isValid() ? parsed.number : v.identifier.trim();
      try {
        const session = await phoneSignIn({ data: { phone, password: v.password } });
        const { error } = await supabase.auth.setSession(session);
        if (error) throw error;
      } catch (e) {
        const message = e instanceof Error ? e.message : "";
        toast.error(
          message && !/invalid/i.test(message) && message.length < 120
            ? message
            : "Invalid phone number or password",
        );
        return;
      }
    }
    // Al iniciar sesión se va a la portada (lo hace useRedirectSignedIn).
    markSessionActivity();
  }
  if (checking) return null;
  return (
    <AuthForm title="Welcome back">
      <div role="note" className="mb-6 rounded-lg border border-border bg-surface p-4 text-sm">
        <p className="font-semibold">Already in touch with the JCM Realty Group team?</p>
        <p className="mt-1 text-muted-foreground">
          Sign in with the email (or phone number) you gave our team and the default password we
          assigned you. The first time, we'll ask you to confirm your email and update your
          information and password. If you haven't contacted us yet,{" "}
          <Link
            to="/register"
            search={returnTo ? { returnTo } : {}}
            className="font-semibold text-foreground underline"
          >
            sign up
          </Link>
          .
        </p>
      </div>
      <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
        <Field
          label="Email or phone number"
          registration={register("identifier")}
          error={errors.identifier?.message}
          autoComplete="username"
        />
        <Field
          label="Password"
          type="password"
          registration={register("password")}
          error={errors.password?.message}
          autoComplete="current-password"
        />
        <Link to="/forgot-password" className="block text-right text-sm underline">
          Forgot password?
        </Link>
        <Button type="submit" size="xl" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Logging in…" : "Log in"}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Don't have an account?{" "}
        <Link
          to="/register"
          search={returnTo ? { returnTo } : {}}
          className="font-semibold text-foreground underline"
        >
          Sign up
        </Link>
      </p>
    </AuthForm>
  );
}
