import { useState } from "react";
import { Navigate, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import PhoneInput from "react-phone-number-input";
import { toast } from "sonner";
import { AuthForm } from "@/components/site/AuthForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import {
  activateAccount,
  getActivationStatus,
  sendActivationCode,
} from "@/lib/client-account.functions";
import { phoneDigits } from "@/lib/company-form";
import { isValidPhoneNumber } from "react-phone-number-input";

export type AccountDetails = { name: string; phone: string; password: string; confirm: string };
export function detailsErrors(d: AccountDetails) {
  const e: Partial<Record<keyof AccountDetails, string>> = {};
  if (d.name.trim().length < 2) e.name = "Enter your full name";
  if (!d.phone || !isValidPhoneNumber(d.phone)) e.phone = "Enter a valid phone number";
  if (d.password.length < 8) e.password = "Password must have at least 8 characters";
  else if (d.password === "looking_home")
    e.password = "Choose a new password, different from the default one";
  if (d.confirm !== d.password) e.confirm = "Passwords must match";
  return e;
}

// Campos de datos personales + contraseña (activación y registro con email existente).
export function DetailsFields({
  value,
  onChange,
  errors,
}: {
  value: AccountDetails;
  onChange: (v: AccountDetails) => void;
  errors: Partial<Record<keyof AccountDetails, string>>;
}) {
  const field = (
    key: "name" | "password" | "confirm",
    label: string,
    type: string,
    autoComplete: string,
  ) => (
    <div className="space-y-2">
      <Label htmlFor={`acc-${key}`} className="text-sm font-bold text-muted-foreground">
        {label}
      </Label>
      <Input
        id={`acc-${key}`}
        type={type}
        autoComplete={autoComplete}
        className="auth-input"
        value={value[key]}
        aria-invalid={Boolean(errors[key])}
        onChange={(e) => onChange({ ...value, [key]: e.target.value })}
      />
      {errors[key] && (
        <p className="text-xs text-destructive" role="alert">
          {errors[key]}
        </p>
      )}
    </div>
  );
  return (
    <>
      {field("name", "Full Name", "text", "name")}
      <div className="space-y-2">
        <Label htmlFor="acc-phone" className="text-sm font-bold text-muted-foreground">
          Phone
        </Label>
        <PhoneInput
          id="acc-phone"
          defaultCountry="US"
          international={false}
          value={value.phone || undefined}
          onChange={(v) => {
            if (v && phoneDigits(v) > 10) return;
            onChange({ ...value, phone: v ?? "" });
          }}
          autoComplete="tel"
        />
        {errors.phone && (
          <p className="text-xs text-destructive" role="alert">
            {errors.phone}
          </p>
        )}
      </div>
      {field("password", "New Password", "password", "new-password")}
      {field("confirm", "Confirm Password", "password", "new-password")}
    </>
  );
}

// Primer ingreso de una cuenta creada por el equipo de JCM: confirmar email con un código,
// actualizar datos y cambiar la contraseña por defecto.
export function ActivatePage() {
  const navigate = useNavigate();
  const loadStatus = useServerFn(getActivationStatus);
  const send = useServerFn(sendActivationCode);
  const activate = useServerFn(activateAccount);
  const status = useQuery({
    queryKey: ["activation"],
    queryFn: () => loadStatus(),
    staleTime: Infinity,
  });
  const [email, setEmail] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [details, setDetails] = useState<AccountDetails | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  if (status.isPending)
    return (
      <AuthForm title="Set up your account">
        <p>Loading…</p>
      </AuthForm>
    );
  if (status.data && !status.data.pending) return <Navigate to="/" replace />;
  const initial = status.data?.pending ? status.data : null;
  const currentEmail = email ?? initial?.email ?? "";
  const currentDetails = details ?? {
    name: initial?.name ?? "",
    phone: initial?.phone ?? "",
    password: "",
    confirm: "",
  };
  const errors = tried ? detailsErrors(currentDetails) : {};

  async function sendCode() {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(currentEmail.trim())) {
      toast.error("Enter a valid email");
      return;
    }
    setBusy(true);
    try {
      await send({ data: { email: currentEmail.trim() } });
      setSentTo(currentEmail.trim().toLowerCase());
      toast.success("We sent you a 6-digit code");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "We couldn't send the code.");
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    setTried(true);
    if (!/^\d{6}$/.test(code.trim())) {
      toast.error("Enter the 6-digit code");
      return;
    }
    if (Object.keys(detailsErrors(currentDetails)).length) return;
    setBusy(true);
    try {
      await activate({
        data: {
          code: code.trim(),
          name: currentDetails.name.trim(),
          phone: currentDetails.phone,
          password: currentDetails.password,
        },
      });
      await supabase.auth.refreshSession();
      toast.success("Your account is ready");
      void navigate({ to: "/", replace: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "We couldn't update your account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthForm title="Set up your account">
      <p className="mb-6 text-sm text-muted-foreground">
        The JCM Realty Group team created your account. To keep it safe, confirm your email and
        choose your own password.
      </p>
      {!sentTo ? (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void sendCode();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="acc-email" className="text-sm font-bold text-muted-foreground">
              Email
            </Label>
            <Input
              id="acc-email"
              type="email"
              autoComplete="email"
              className="auth-input"
              value={currentEmail}
              onChange={(e) => setEmail(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              We'll send a 6-digit code to this email.
            </p>
          </div>
          <Button type="submit" size="xl" className="w-full" disabled={busy}>
            {busy ? "Sending…" : "Send code"}
          </Button>
        </form>
      ) : (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void finish();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="acc-code" className="text-sm font-bold text-muted-foreground">
              Code sent to {sentTo}
            </Label>
            <Input
              id="acc-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className="auth-input tracking-[0.4em]"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
            <button
              type="button"
              className="text-xs underline"
              disabled={busy}
              onClick={() => setSentTo(null)}
            >
              Change email or resend the code
            </button>
          </div>
          <DetailsFields value={currentDetails} onChange={setDetails} errors={errors} />
          <Button type="submit" size="xl" className="w-full" disabled={busy}>
            {busy ? "Saving…" : "Save and continue"}
          </Button>
        </form>
      )}
      <button
        type="button"
        className="mt-6 block w-full text-center text-sm text-muted-foreground underline"
        onClick={() => void supabase.auth.signOut().then(() => navigate({ to: "/login" }))}
      >
        Sign out
      </button>
    </AuthForm>
  );
}
