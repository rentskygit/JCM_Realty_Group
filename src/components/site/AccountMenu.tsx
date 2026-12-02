import { Link } from "@tanstack/react-router";
import {
  CalendarDays,
  FileCheck2,
  FileText,
  LayoutDashboard,
  LogOut,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
export function AccountMenu() {
  const { user, profile, signOut } = useAuth();
  if (!user) return null;
  const name = profile?.name || user.email || "User";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="default"
          size="icon"
          className="shrink-0 rounded-full"
          aria-label="Account menu"
          title="Account menu"
        >
          {name.charAt(0).toUpperCase()}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 max-w-[calc(100vw-2rem)]">
        <DropdownMenuLabel>
          <p className="break-words font-semibold">{name}</p>
          <p className="mt-1 break-all text-xs font-normal text-muted-foreground">{user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/profile">
            <UserRound />
            My profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/dashboard">
            <LayoutDashboard />
            Dashboard
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {profile?.role?.split(",").some((role) => role.trim() === "client") && (
          <>
            <DropdownMenuItem asChild>
              <Link to="/showings" search={{ page: 1 }}>
                <CalendarDays />
                My Showings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/qualifications">
                <FileCheck2 />
                My Qualification
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/applications">
                <FileText />
                My Application
              </Link>
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onSelect={() => void signOut()}
        >
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
