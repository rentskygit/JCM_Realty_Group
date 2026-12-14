import { createFileRoute } from "@tanstack/react-router";

// API de compañías: https://jcmrealtygroup.com/api/v1/...
// Se autentica con una llave de la compañía (Authorization: Bearer jcm_...).
// Documentación: /developers/api
async function handle({ request, params }: { request: Request; params: { _splat?: string } }) {
  const { handleApiRequest } = await import("@/lib/api/router.server");
  return handleApiRequest(request, params._splat ?? "");
}

export const Route = createFileRoute("/api/v1/$")({
  server: {
    handlers: {
      GET: handle,
      POST: handle,
      PATCH: handle,
      PUT: handle,
      DELETE: handle,
    },
  },
});
