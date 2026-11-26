import type * as React from "react";
import { Link } from "@tanstack/react-router";

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <p>© {new Date().getFullYear()} JCM Realty Group. Massachusetts apartment rentals.</p>
        <div className="flex gap-6">
          <Link to="/apartments" className="hover:text-foreground">Apartments</Link>
          <Link to="/login" className="hover:text-foreground">Login</Link>
          <Link to="/register" className="hover:text-foreground">Sign up</Link>
        </div>
      </div>
    </footer>
  );
}

export function PageShell({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-col">{children}</div>;
}
