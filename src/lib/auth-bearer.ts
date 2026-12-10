import { createMiddleware } from "@tanstack/react-start";
import { COMPANY_HEADER, readSelectedCompany } from "@/lib/company";

export const attachAuthBearer = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const { supabase } = await import("@/integrations/supabase/client");
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return next({ headers: {} });
  // Only Super Admin's choice is honoured by the server; for everyone else it is ignored.
  const company = readSelectedCompany();
  return next({
    headers: { Authorization: `Bearer ${session.access_token}`, ...(company ? { [COMPANY_HEADER]: company } : {}) },
  });
});
