import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { toast } from "sonner";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
async function readProfile(id: string) {
  const [details, roles] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", id),
  ]);
  return {
    data: details.data
      ? { ...details.data, role: roles.data?.map((r) => r.role).join(", ") || "client" }
      : null,
    error: details.error || roles.error,
  };
}
type AuthState = {
  user: User | null;
  profile: Profile | null;
  modules: string[];
  isSuperAdmin: boolean;
  isAdmin: boolean;
  hasModule: (key: string) => boolean;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};
const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [modules, setModules] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();
  async function refreshProfile() {
    const {
      data: { user: current },
    } = await supabase.auth.getUser();
    if (!current) return;
    setUser(current);
    const [{ data, error }, permissions] = await Promise.all([
      readProfile(current.id),
      supabase.rpc("my_modules"),
    ]);
    if (error) {
      toast.error("Couldn't load your profile");
      return;
    }
    setProfile(data);
    setModules(permissions.error ? [] : (permissions.data ?? []));
  }
  useEffect(() => {
    let alive = true;
    let version = 0;
    async function sync() {
      const v = ++version;
      const {
        data: { user: current },
      } = await supabase.auth.getUser();
      if (!alive || v !== version) return;
      setUser(current);
      if (current) {
        const [{ data, error }, permissions] = await Promise.all([
          readProfile(current.id),
          supabase.rpc("my_modules"),
        ]);
        if (!alive || v !== version) return;
        setProfile(data);
        setModules(permissions.error ? [] : (permissions.data ?? []));
        if (permissions.error) toast.error("Couldn't load your permissions");
        if (error) toast.error("Couldn't load your profile");
      } else {
        setProfile(null);
        setModules([]);
      }
      setLoading(false);
    }
    void sync();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (!["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED", "PASSWORD_RECOVERY"].includes(event)) return;
      if (event === "SIGNED_OUT") {
        setUser(null);
        setProfile(null);
        setModules([]);
      }
      setTimeout(() => {
        void sync();
        void router.invalidate();
      }, 0);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [router]);
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error(error.message);
      return;
    }
    setUser(null);
    setProfile(null);
    setModules([]);
    await navigate({ to: "/", replace: true });
  }
  const roles = (profile?.role ?? "").split(",").map((role) => role.trim());
  const isSuperAdmin = Boolean(user) && roles.includes("super_admin");
  const isAdmin = isSuperAdmin || (Boolean(user) && roles.includes("admin"));
  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        modules,
        isSuperAdmin,
        isAdmin,
        hasModule: (key) => Boolean(user) && (isSuperAdmin || modules.includes(key)),
        loading,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const state = useContext(AuthContext);
  if (!state) throw new Error("useAuth requires AuthProvider");
  return state;
}
