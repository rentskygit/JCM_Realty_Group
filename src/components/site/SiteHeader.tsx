import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";

const linkCls = "text-sm font-medium text-muted-foreground transition-colors hover:text-foreground";

export function SiteHeader() {
  const session = useSession();
  const navigate = useNavigate();
  const qc = useQueryClient();

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/login", replace: true });
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="text-lg font-bold tracking-tight">JCM Realty Group</Link>
        <nav className="flex items-center gap-4 sm:gap-6">
          <Link to="/apartments" className={linkCls} activeProps={{ className: "text-foreground" }}>Apartments</Link>
          {session ? (
            <>
              <Link to="/dashboard" className={linkCls}>Dashboard</Link>
              <button onClick={signOut} className={linkCls}>Sign out</button>
            </>
          ) : (
            <>
              <Link to="/login" className={linkCls}>Login</Link>
              <Link to="/register" className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/85">Sign up</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
