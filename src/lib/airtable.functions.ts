import { createServerFn } from "@tanstack/react-start";
import { requirePropertyAdmin } from "@/lib/admin.functions";

// Solo el personal de JCM (empresa operadora) y Super Admin ven y ejecutan la sincronización.
async function canSync(userId: string) {
  const { companyScope, isOperatorCompany } = await import("@/lib/company-scope.server");
  const scope = await companyScope(userId);
  return scope.platform || (await isOperatorCompany(scope.companyId));
}

export const getAirtableSyncStatus = createServerFn({ method: "POST" })
  .middleware([requirePropertyAdmin])
  .handler(async ({ context }) => {
    if (!(await canSync(context.userId))) return { enabled: false as const };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [runs, toEdit, links] = await Promise.all([
      supabaseAdmin
        .from("airtable_sync_runs")
        .select(
          "id,trigger,started_at,finished_at,ok,imported,updated_web,updated_airtable,created_airtable,pending,errors",
        )
        .order("started_at", { ascending: false })
        .limit(5),
      supabaseAdmin
        .from("properties")
        .select("id", { count: "exact", head: true })
        .eq("status", "to_edit"),
      supabaseAdmin
        .from("airtable_property_links")
        .select("record_id", { count: "exact", head: true }),
    ]);
    if (runs.error) {
      return {
        enabled: true as const,
        ready: false,
        message: "Run docs/sql/paso-22-airtable.sql in Supabase to turn on the Airtable sync.",
        runs: [],
        toEdit: 0,
        linked: 0,
      };
    }
    return {
      enabled: true as const,
      ready: true,
      message: null,
      runs: runs.data.map((r) => ({
        ...r,
        errors: Array.isArray(r.errors) ? (r.errors as string[]) : [],
      })),
      toEdit: toEdit.count ?? 0,
      linked: links.count ?? 0,
    };
  });

export const syncAirtableNow = createServerFn({ method: "POST" })
  .middleware([requirePropertyAdmin])
  .handler(async ({ context }) => {
    if (!(await canSync(context.userId)))
      throw Object.assign(new Error("Only JCM can sync with Airtable."), { statusCode: 403 });
    const { runAirtableSync } = await import("@/lib/airtable.server");
    return runAirtableSync("manual");
  });

// Estado de Airtable de cada propiedad, para la lista de Properties.
export const listAirtableStatuses = createServerFn({ method: "POST" })
  .middleware([requirePropertyAdmin])
  .handler(async ({ context }) => {
    if (!(await canSync(context.userId))) return {} as Record<string, string | null>;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const out: Record<string, string | null> = {};
    for (let from = 0; ; from += 1000) {
      const r = await supabaseAdmin
        .from("airtable_property_links")
        .select("property_id,airtable_status")
        .not("property_id", "is", null)
        .order("record_id")
        .range(from, from + 999);
      if (r.error) return out;
      for (const row of r.data) if (row.property_id) out[row.property_id] = row.airtable_status;
      if (r.data.length < 1000) break;
    }
    return out;
  });
