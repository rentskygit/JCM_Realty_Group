import { Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";
import { showAdministratorLayout } from "@/lib/navigation-layout";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";

const linkCls = "text-sm font-medium text-muted-foreground transition-colors hover:text-foreground";

export function SiteHeader() {
  const { user, profile, loading, modules, signOut } = useAuth();

  if (showAdministratorLayout(Boolean(user), profile?.role, loading, modules)) return null;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="text-lg font-bold tracking-tight">JCM Realty Group</Link>
        <nav aria-label="Public navigation" className="flex items-center gap-4 sm:gap-6">
          <Link to="/apartments" className={linkCls} activeProps={{ className: "text-foreground" }}>Apartments</Link>
          {loading ? <Skeleton className="h-9 w-24" /> : user ? (
            <>
              <Link to="/dashboard" className={linkCls}>Dashboard</Link>
              <DropdownMenu><DropdownMenuTrigger asChild><Button variant="default" size="icon" className="rounded-full" aria-label="Account menu">{(profile?.name || user.email || "U").charAt(0).toUpperCase()}</Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem asChild><Link to="/profile">My Profile</Link></DropdownMenuItem><DropdownMenuItem onSelect={() => void signOut()}>Sign out</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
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
