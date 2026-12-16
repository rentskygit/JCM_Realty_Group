import { useEffect, useState, type ReactNode } from "react";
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
  ChevronDown,
  FolderKanban,
  Briefcase,
  KeyRound,
  ScrollText,
  ClipboardCheck,
  Activity,
  Code2,
  type LucideIcon,
} from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/hooks/useAuth";
import { isAdminPage } from "@/lib/navigation-layout";
import { AccountMenu } from "@/components/site/AccountMenu";
import { LanguageSwitcher } from "@/components/site/LanguageSwitcher";
import { CompanyBanner, CompanySwitcher } from "@/components/admin/CompanySwitcher";
import { useCompanyContext } from "@/hooks/useCompany";

type NavPath =
  | "/"
  | "/apartments"
  | "/dashboard"
  | "/admin/properties"
  | "/admin/categories"
  | "/admin/clients"
  | "/admin/qualifications"
  | "/admin/applications"
  | "/admin/showings"
  | "/admin/users"
  | "/admin/roles"
  | "/admin/audit-log"
  | "/admin/companies"
  | "/admin/owner-reviews"
  | "/admin/company-activity"
  | "/admin/api";
type NavItem = { title: string; to: NavPath; Icon: LucideIcon };
type NavGroup = { key: string; title: string; Icon: LucideIcon; items: NavItem[] };

// Enlaces generales (siempre sueltos)
const topItems: NavItem[] = [
  { title: "Home", to: "/", Icon: Home },
  { title: "Apartments", to: "/apartments", Icon: Building2 },
  { title: "Dashboard", to: "/dashboard", Icon: LayoutDashboard },
];

// Módulos relacionados, agrupados en menús desplegables
const groups: NavGroup[] = [
  {
    key: "listings",
    title: "Listings",
    Icon: FolderKanban,
    items: [
      { title: "Properties", to: "/admin/properties", Icon: Building2 },
      { title: "Categories", to: "/admin/categories", Icon: Layers },
    ],
  },
  {
    key: "client-management",
    title: "Client management",
    Icon: Briefcase,
    items: [
      { title: "Clients", to: "/admin/clients", Icon: Users },
      { title: "Qualifications", to: "/admin/qualifications", Icon: FileCheck2 },
      { title: "Applications", to: "/admin/applications", Icon: FileText },
      { title: "Showings", to: "/admin/showings", Icon: CalendarDays },
    ],
  },
  {
    // Compañías socias: revisar aplicaciones de sus propiedades y ver su trazabilidad.
    key: "owner",
    title: "Owner portal",
    Icon: ClipboardCheck,
    items: [
      { title: "Application reviews", to: "/admin/owner-reviews", Icon: FileCheck2 },
      { title: "Company activity", to: "/admin/company-activity", Icon: Activity },
      // Solo el dueño de la compañía y el Super Admin
      { title: "API", to: "/admin/api", Icon: Code2 },
    ],
  },
  {
    key: "access",
    title: "Access control",
    Icon: KeyRound,
    items: [
      { title: "Users", to: "/admin/users", Icon: UserCog },
      { title: "Roles & Permissions", to: "/admin/roles", Icon: ShieldCheck },
    ],
  },
  {
    // Platform modules: Super Admin only.
    key: "platform",
    title: "Platform",
    Icon: ShieldCheck,
    items: [
      { title: "Companies", to: "/admin/companies", Icon: Building2 },
      { title: "Audit log", to: "/admin/audit-log", Icon: ScrollText },
    ],
  },
];
const platformOnly = new Set<string>(["/admin/audit-log", "/admin/companies"]);

// Rutas que se marcan activas también en sus subpáginas
const prefixActive = new Set<string>([
  "/apartments",
  "/admin/properties",
  "/admin/categories",
  "/admin/qualifications",
  "/admin/applications",
  "/admin/showings",
  "/admin/companies",
  "/admin/owner-reviews",
  "/admin/api",
]);

const GROUPS_KEY = "jcm.adminNav.groups";
function readGroupState(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(GROUPS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function AdminLayout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const { user, profile, signOut, modules = [] } = useAuth();
  // Super Admin ve todo; los demás (incluido Admin) ven los módulos que tengan asignados.
  const superAdmin = (profile?.role ?? "").split(",").some((role) => role.trim() === "super_admin");
  const company = useCompanyContext();
  const allowed = (item: NavItem) =>
    item.to === "/admin/api"
      ? superAdmin || company.data?.apiEnabled === true
      : !item.to.startsWith("/admin/") ||
        superAdmin ||
        (!platformOnly.has(item.to) && modules.includes(item.to.slice(7).replace(/-/g, "_")));
  const visibleGroups = groups
    .map((g) => ({ ...g, items: g.items.filter(allowed) }))
    .filter((g) => g.items.length > 0);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const inGroup = (g: NavGroup) =>
    g.items.some((i) => pathname === i.to || pathname.startsWith(`${i.to}/`));
  // Todos los grupos arrancan abiertos; el usuario puede cerrarlos y se recuerda en este navegador.
  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>({});
  useEffect(() => setGroupOpen(readGroupState()), []);
  useEffect(() => {
    const active = groups.find(inGroup);
    if (active && groupOpen[active.key] === false)
      setGroupOpen((s) => ({ ...s, [active.key]: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  function toggleGroup(key: string, value: boolean) {
    setGroupOpen((s) => {
      const next = { ...s, [key]: value };
      try {
        localStorage.setItem(GROUPS_KEY, JSON.stringify(next));
      } catch {
        /* El almacenamiento puede estar deshabilitado. */
      }
      return next;
    });
  }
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
        {topItems.map((item) => (
          <NavLink key={item.to} item={item} mini={mini} onNavigate={() => setOpen(false)} />
        ))}
        {visibleGroups.map((g) =>
          mini || g.items.length === 1 ? (
            // Barra lateral contraída (o grupo con un solo módulo): íconos sueltos con separador.
            <div key={g.key} className="space-y-1 border-t border-border pt-1">
              {g.items.map((item) => (
                <NavLink key={item.to} item={item} mini={mini} onNavigate={() => setOpen(false)} />
              ))}
            </div>
          ) : (
            <Collapsible
              key={g.key}
              open={groupOpen[g.key] ?? true}
              onOpenChange={(v) => toggleGroup(g.key, v)}
            >
              <CollapsibleTrigger asChild>
                <Button
                  variant="ghost"
                  className={`group h-11 w-full justify-start px-4 hover:bg-muted ${inGroup(g) ? "font-semibold" : ""}`}
                  title={g.title}
                >
                  <g.Icon />
                  <span className="min-w-0 flex-1 whitespace-normal text-left leading-tight">
                    {g.title}
                  </span>
                  <ChevronDown className="transition-transform group-data-[state=open]:rotate-180" />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="ml-5 space-y-1 border-l border-border pl-2">
                {g.items.map((item) => (
                  <NavLink
                    key={item.to}
                    item={item}
                    mini={false}
                    onNavigate={() => setOpen(false)}
                  />
                ))}
              </CollapsibleContent>
            </Collapsible>
          ),
        )}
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
          {superAdmin && <CompanySwitcher />}
          {adminPage && (
            <span
              className={`text-sm text-muted-foreground ${superAdmin ? "hidden lg:inline" : ""}`}
            >
              Administration
            </span>
          )}
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitcher />
            <AccountMenu />
          </div>
        </header>
        {superAdmin && <CompanyBanner />}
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

function NavLink({
  item: { title, to, Icon },
  mini,
  onNavigate,
}: {
  item: NavItem;
  mini: boolean;
  onNavigate: () => void;
}) {
  return (
    <Button
      asChild
      variant="ghost"
      className={`h-11 w-full justify-start hover:bg-muted ${mini ? "px-3" : "px-4"}`}
    >
      <Link
        to={to}
        activeOptions={{ exact: !prefixActive.has(to) }}
        activeProps={{ className: "bg-muted font-bold" }}
        aria-label={title}
        title={title}
        onClick={onNavigate}
      >
        <Icon />
        {!mini && (
          <span className="min-w-0 whitespace-normal text-left leading-tight">{title}</span>
        )}
      </Link>
    </Button>
  );
}
