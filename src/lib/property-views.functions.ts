import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requirePropertyAdmin } from "@/lib/admin.functions";

// Público: registra una visita a la ficha de un apartamento.
// Si hay sesión, se asocia al usuario; si no, se usa la IP (igual que el sistema anterior).
export const trackPropertyView = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => z.object({ propertyId: z.uuid() }).parse(v))
  .handler(async ({ data }) => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const headers = getRequest()?.headers;
      let userId: string | null = null;
      const auth = headers?.get("authorization");
      if (auth?.startsWith("Bearer ")) {
        const user = await supabaseAdmin.auth.getUser(auth.slice(7));
        userId = user.data.user?.id ?? null;
      }
      const ip =
        headers?.get("cf-connecting-ip") ||
        headers?.get("x-real-ip") ||
        headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        null;
      const result = await supabaseAdmin.rpc("track_property_view", {
        p_property_id: data.propertyId,
        p_user_id: userId as unknown as string,
        p_ip: ip as unknown as string,
        p_user_agent: (headers?.get("user-agent") ?? "").slice(0, 255),
      });
      return result.error ? false : Boolean(result.data);
    } catch {
      // Contar visitas nunca debe romper la página.
      return false;
    }
  });

export type PropertyViewStats = {
  total: number;
  unique_users: number;
  unique_ips: number;
  last_viewed_at: string | null;
  by_user: {
    user_id: string;
    name: string | null;
    email: string | null;
    total: number;
    last_viewed_at: string;
  }[];
};

// Quien tenga el módulo Properties
export const getPropertyViewStats = createServerFn({ method: "POST" })
  .middleware([requirePropertyAdmin])
  .inputValidator((v: unknown) => z.object({ propertyId: z.uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { companyScope, assertPropertyInScope } = await import("@/lib/company-scope.server");
    await assertPropertyInScope(await companyScope(context.userId), data.propertyId);
    const result = await supabaseAdmin.rpc("property_view_stats", {
      p_property_id: data.propertyId,
    });
    if (result.error) throw new Error("Couldn't load view statistics.");
    return result.data as unknown as PropertyViewStats;
  });
