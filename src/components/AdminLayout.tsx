import { useState } from "react";
import { Link, Outlet } from "@tanstack/react-router";
import { LayoutDashboard, Building2, Layers, Users, CalendarDays, UserCog, PanelLeftClose, PanelLeftOpen, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";

const items = [
  { title: "Dashboard", to: "/dashboard", Icon: LayoutDashboard },
  { title: "Properties", to: "/admin/properties", Icon: Building2 },
  { title: "Categories", to: "/admin/categories", Icon: Layers },
  { title: "Clients", to: "/admin/clients", Icon: Users },
  { title: "Showings", to: "/admin/showings", Icon: CalendarDays },
  { title: "Users", to: "/admin/users", Icon: UserCog },
] as const;

export function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const { user, profile } = useAuth();
  const name = profile?.name || user?.email || "Administrator";
  const navigation = (mini: boolean) => <div className="flex h-full min-h-0 flex-col">
    <Link to="/" className="px-3 py-7 text-base font-bold sm:px-4" title="JCM Realty Group">{mini ? "JCM" : <><span className="sm:hidden">JCM</span><span className="hidden sm:inline">JCM Realty Group</span></>}</Link>
    <nav className="flex-1 space-y-1 px-2" aria-label="Administration">{items.map(({ title, to, Icon }) => <Button key={to} asChild variant="ghost" className={`h-11 w-full justify-start hover:bg-muted ${mini ? "px-3" : "px-4"}`}>
      <Link to={to} activeProps={{ className: "bg-muted font-bold" }} aria-label={title} title={title}><Icon />{!mini && <span className="hidden sm:inline">{title}</span>}</Link>
    </Button>)}</nav>
    <div className="border-t border-border p-3 sm:p-4"><div className="flex items-center gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">{name.charAt(0).toUpperCase()}</span>{!mini && <span className="hidden truncate text-sm font-medium sm:inline" title={name}>{name}</span>}</div><Button asChild variant="link" className="mt-3 h-auto p-0"><Link to="/" aria-label="Back to site" title="Back to site"><ArrowLeft />{!mini && <span className="hidden sm:inline">Back to site</span>}</Link></Button></div>
  </div>;
  return <div className="flex min-h-screen bg-background">
    <aside aria-label="Admin sidebar" className={`sticky top-0 z-10 h-dvh shrink-0 self-start overflow-y-auto border-r border-border bg-card ${collapsed ? "w-16" : "w-16 sm:w-48 lg:w-60"}`}>{navigation(collapsed)}</aside>
    <div className="min-w-0 flex-1">
      <header className="flex h-16 items-center gap-3 border-b border-border px-4 sm:px-8">
        <Button variant="ghost" size="icon" className="hidden sm:inline-flex" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCollapsed((value) => !value)}>{collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}</Button>
        <span className="text-sm text-muted-foreground">Administration</span>
      </header>
      <main className="min-w-0 p-4 sm:p-8"><Outlet /></main>
    </div>
  </div>;
}