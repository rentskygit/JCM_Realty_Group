import { createFileRoute } from "@tanstack/react-router";

// Llamado cada 5 minutos por la tarea programada de Supabase (pg_cron + pg_net).
// Protegido con la clave AIRTABLE_SYNC_SECRET en el encabezado x-sync-secret.
function sameSecret(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const Route = createFileRoute("/api/airtable-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["AIRTABLE_SYNC_SECRET"];
        const given = request.headers.get("x-sync-secret") ?? "";
        if (!secret || !given || !sameSecret(secret, given))
          return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        try {
          const { runAirtableSync } = await import("@/lib/airtable.server");
          const { runLeadsSync } = await import("@/lib/airtable-leads.server");
          // ?only=leads → solo leads, importando más por vez (tarea temporal para ponerse al día)
          if (new URL(request.url).searchParams.get("only") === "leads") {
            const leads = await runLeadsSync({ maxNewUsers: 150, timeBudgetMs: 70_000 }).catch(
              (e: unknown) => ({ error: String(e) }),
            );
            return new Response(JSON.stringify({ leads }), {
              headers: { "Content-Type": "application/json" },
            });
          }
          const properties = await runAirtableSync("schedule").catch((e: unknown) => ({
            error: String(e),
          }));
          const leads = await runLeadsSync().catch((e: unknown) => ({ error: String(e) }));
          // Después de los leads, para que las qualifications encuentren a sus clientes.
          const { runQualificationsSync } = await import("@/lib/airtable-qualifications.server");
          const qualifications = await runQualificationsSync().catch((e: unknown) => ({
            error: String(e),
          }));
          const result = { properties, leads, qualifications };
          return new Response(JSON.stringify(result), {
            headers: { "Content-Type": "application/json" },
          });
        } catch (error) {
          console.error("[airtable] scheduled sync failed:", error);
          return new Response(
            JSON.stringify({ error: error instanceof Error ? error.message : "Sync failed" }),
            {
              status: 500,
              headers: { "Content-Type": "application/json" },
            },
          );
        }
      },
    },
  },
});
