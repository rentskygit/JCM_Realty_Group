import { useState } from "react";
import { Link, Outlet } from "@tanstack/react-router";
import { LayoutDashboard, Building2, Layers, Users, CalendarDays, UserCog, Menu, PanelLeftClose, PanelLeftOpen, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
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
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const { user, profile } = useAuth();
  const name = profile?.name || user?.email || "Administrator";
  const navigation = (mini: boolean) => <div className="flex h-full min-h-0 flex-col">
    <Link to="/" className="px-4 py-7 text-base font-bold" title="JCM Realty Group">{mini ? "JCM" : "JCM Realty Group"}</Link>
    <nav className="flex-1 space-y-1 px-2" aria-label="Administration">{items.map(({ title, to, Icon }) => <Button key={to} asChild variant="ghost" className={`h-11 w-full justify-start hover:bg-muted ${mini ? "px-3" : "px-4"}`}>
      <Link to={to} activeProps={{ className: "bg-muted font-bold" }} onClick={() => setOpen(false)} title={mini ? title : undefined}><Icon />{!mini && title}</Link>
    </Button>)}</nav>
    <div className="border-t border-border p-4"><div className="flex items-center gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">{name.charAt(0).toUpperCase()}</span>{!mini && <span className="truncate text-sm font-medium" title={name}>{name}</span>}</div><Button asChild variant="link" className="mt-3 h-auto p-0"><Link to="/" title="Back to site"><ArrowLeft />{!mini && "Back to site"}</Link></Button></div>
  </div>;
  return <div className="min-h-screen bg-background">
    <aside aria-label="Admin sidebar" className={`fixed inset-y-0 left-0 z-30 hidden overflow-y-auto border-r border-border bg-card sm:block ${collapsed ? "w-16" : "w-48 lg:w-60"}`}>{navigation(collapsed)}</aside>
    <div className={`min-w-0 ${collapsed ? "sm:ml-16" : "sm:ml-48 lg:ml-60"}`}>
      <header className="flex h-16 items-center gap-3 border-b border-border px-4 sm:px-8">
        <Button variant="ghost" size="icon" className="sm:hidden" aria-label="Open admin menu" title="Open admin menu" onClick={() => setOpen(true)}><Menu /></Button>
        <Button variant="ghost" size="icon" className="hidden sm:inline-flex" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCollapsed((value) => !value)}>{collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}</Button>
        <span className="text-sm text-muted-foreground">Administration</span>
      </header>
      <main className="min-w-0 p-4 sm:p-8"><Outlet /></main>
    </div>
    <Sheet open={open} onOpenChange={setOpen}><SheetContent side="left" className="w-60 p-0" aria-describedby={undefined}><SheetTitle className="sr-only">Administration menu</SheetTitle>{navigation(false)}</SheetContent></Sheet>
  </div>;
}