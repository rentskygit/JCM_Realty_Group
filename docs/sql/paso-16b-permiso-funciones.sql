-- =====================================================================
-- PASO 16b — Corrección: el servidor (service_role) no tenía permiso para usar
-- las funciones nuevas de estados del cliente. Ejecutar UNA vez. Es idempotente.
-- =====================================================================
grant execute on function public.client_derived_status(uuid) to service_role;
grant execute on function public.bump_client_status(uuid) to service_role;
grant execute on function public.client_status_rank(text) to service_role;
