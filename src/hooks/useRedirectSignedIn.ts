import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";
import { safeShowingReturn } from "@/lib/showings";

// Login y Sign up no se muestran a quien ya tiene la sesión iniciada:
// se le envía a la portada (o al apartamento desde el que venía a agendar).
export function useRedirectSignedIn(returnTo?: string) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const signedIn = !loading && Boolean(user);
  useEffect(() => {
    if (!signedIn) return;
    const destination = safeShowingReturn(returnTo);
    if (destination.startsWith("/apartments/"))
      void navigate({
        to: "/apartments/$slug",
        params: { slug: destination.slice(12) },
        replace: true,
      });
    else void navigate({ to: "/", replace: true });
  }, [signedIn, returnTo, navigate]);
  return { checking: loading || signedIn };
}
