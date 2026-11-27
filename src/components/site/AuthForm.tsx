import type { ReactNode } from "react";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { UseFormRegisterReturn } from "react-hook-form";

export function AuthForm({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex flex-1 items-center justify-center bg-surface px-4 py-12">
        <section className="auth-card w-full max-w-[440px] rounded-lg border border-border bg-background p-6 sm:p-8">
          <p className="text-sm font-bold">JCM Realty Group</p>
          <h1 className="mb-7 mt-3 text-3xl">{title}</h1>
          {children}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
export function Field({
  label,
  registration,
  error,
  type = "text",
  autoComplete,
  maxLength,
  id = registration.name,
}: {
  label: string;
  registration: UseFormRegisterReturn;
  error?: string | undefined;
  type?: string;
  autoComplete?: string;
  maxLength?: number;
  id?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-sm font-bold text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        type={type}
        autoComplete={autoComplete}
        maxLength={maxLength}
        {...registration}
        className="auth-input"
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <p id={`${id}-error`} className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
