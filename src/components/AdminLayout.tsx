import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  Home,
  LayoutDashboard,
  Building2,
  Layers,
  Users,
  CalendarDays,
  FileCheck2,
  FileText,
  UserCog,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowLeft,
  Menu,
  LogOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/hooks/useAuth";
import { isAdminPage } from "@/lib/navigation-layout";
import { canManageProperties } from "@/lib/admin-properties";
import { AccountMenu } from "@/components/site/AccountMenu";

const items = [
  { title: "Home", to: "/", Icon: Home },
  { title: "Apartments", to: "/apartments", Icon: Building2 },
  { title: "Dashboard", to: "/dashboard", Icon: LayoutDashboard },
  { title: "Properties", to: "/admin/properties", Icon: Building2 },
  { title: "Categories", to: "/admin/categories", Icon: Layers },
  { title: "Clients", to: "/admin/clients", Icon: Users },
  { title: "Qualifications", to: "/admin/qualifications", Icon: FileCheck2 },
  { title: "Applications", to: "/admin/applications", Icon: FileText },
  { title: "Showings", to: "/admin/showings", Icon: CalendarDays },
  { title: "Users", to: "/admin/users", Icon: UserCog },
  { title: "Roles & Permissions", to: "/admin/roles", Icon: ShieldCheck },
] as const;

export function AdminLayout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const { user, profile, signOut, modules = [] } = useAuth();
  const admin = canManageProperties((profile?.role ?? "").split(",").map((role) => role.trim()));
  const visibleItems = items.filter((item) => {
    if (item.to === "/admin/properties" || item.to === "/admin/categories") return admin;
    return !item.to.startsWith("/admin/") || admin || modules.includes(item.to.slice(7));
  });
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const adminPage = isAdminPage(pathname);
  const name = profile?.name || user?.email || "Administrator";
  const navigation = (mini: boolean) => (
    <div className="flex h-full min-h-0 flex-col">
      <Link
        to="/"
        className="px-4 py-7 text-base font-bold"
        title="JCM Realty Group"
        onClick={() => setOpen(false)}
      >
        {mini ? "JCM" : "JCM Realty Group"}
      </Link>
      <nav className="flex-1 space-y-1 px-2" aria-label="Administration">
        {visibleItems.map(({ title, to, Icon }) => (
          <Button
            key={to}
            asChild
            variant="ghost"
            className={`h-11 w-full justify-start hover:bg-muted ${mini ? "px-3" : "px-4"}`}
          >
            <Link
              to={to}
              activeOptions={{
                exact:
                  to !== "/admin/properties" &&
                  to !== "/apartments" &&
                  to !== "/admin/categories" &&
                  to !== "/admin/qualifications" &&
                  to !== "/admin/applications",
              }}
              activeProps={{ className: "bg-muted font-bold" }}
              aria-label={title}
              title={title}
              onClick={() => setOpen(false)}
            >
              <Icon />
              {!mini && (
                <span className="min-w-0 whitespace-normal text-left leading-tight">{title}</span>
              )}
            </Link>
          </Button>
        ))}
      </nav>
      <div className="border-t border-border p-4">
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">
            {name.charAt(0).toUpperCase()}
          </span>
          {!mini && (
            <div className="min-w-0">
              <span className="block truncate text-sm font-medium" title={name}>
                {name}
              </span>
              <span className="block truncate text-xs text-muted-foreground" title={user?.email}>
                {user?.email}
              </span>
            </div>
          )}
        </div>
        <div className="flex flex-col items-start gap-3 pt-3">
        <Button asChild variant="link" className="h-auto p-0">
          <Link
            to="/profile"
            aria-label="My profile"
            title="My profile"
            onClick={() => setOpen(false)}
          >
            {mini ? <UserCog /> : "My profile"}
          </Link>
        </Button>
        <Button asChild variant="link" className="h-auto p-0">
          <Link
            to="/"
            aria-label="Back to site"
            title="Back to site"
            onClick={() => setOpen(false)}
          >
            <ArrowLeft />
            {!mini && "Back to site"}
          </Link>
        </Button>
        </div>
        <Button
          variant="ghost"
          className="mt-3 w-full justify-start px-0 text-destructive hover:text-destructive"
          aria-label="Sign out"
          title="Sign out"
          onClick={() => {
            setOpen(false);
            void signOut();
          }}
        >
          <LogOut />
          {!mini && "Sign out"}
        </Button>
      </div>
    </div>
  );
  return (
    <div className="flex min-h-screen bg-background">
      <aside
        aria-label="Admin sidebar"
        className={`sticky top-0 z-10 hidden h-dvh shrink-0 self-start overflow-y-auto border-r border-border bg-card sm:block ${collapsed ? "w-16" : "w-48 lg:w-60"}`}
      >
        {navigation(collapsed)}
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex h-16 items-center gap-3 border-b border-border px-4 sm:px-8">
          <Button
            variant="ghost"
            size="icon"
            className="sm:hidden"
            aria-label="Open admin menu"
            title="Open admin menu"
            onClick={() => setOpen(true)}
          >
            <Menu />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="hidden sm:inline-flex"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((value) => !value)}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
          {adminPage && <span className="text-sm text-muted-foreground">Administration</span>}
          <div className="ml-auto">
            <AccountMenu />
          </div>
        </header>
        <main className={adminPage ? "min-w-0 p-4 sm:p-8" : "min-w-0"}>{children}</main>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-60 overflow-y-auto p-0" aria-describedby={undefined}>
          <SheetTitle className="sr-only">Administration menu</SheetTitle>
          {navigation(false)}
        </SheetContent>
      </Sheet>
    </div>
  );
}
