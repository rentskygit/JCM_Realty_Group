-- =====================================================================
-- PASO 30 — Revisión completa cada noche (clientes/leads, qualifications y propiedades)
-- Ejecutar en Supabase → SQL Editor. Es idempotente (se puede ejecutar más de una vez).
--
-- Cada noche a las 2:00 a. m. (hora de Colombia = 07:00 UTC) se marca el inicio de una
-- revisión completa. Desde ahí, la sincronización de cada 5 minutos revisa por partes TODOS
-- los leads y qualifications vinculados (no solo los modificados) hasta terminar.
-- Las propiedades ya se revisan completas en cada sincronización.
-- =====================================================================

alter table public.airtable_leads_state
  add column if not exists full_cursor text,
  add column if not exists full_started_at timestamptz,
  add column if not exists full_done_at timestamptz;

alter table public.airtable_qualifications_state
  add column if not exists full_cursor text,
  add column if not exists full_started_at timestamptz,
  add column if not exists full_done_at timestamptz;

-- Inicia la revisión completa (full_cursor = '' significa "empezar desde el principio")
create or replace function public.airtable_start_full_sync() returns void
language sql security definer set search_path to 'public' as $$
  update public.airtable_leads_state
     set full_cursor = '', full_started_at = now()
   where id = 1;
  update public.airtable_qualifications_state
     set full_cursor = '', full_started_at = now()
   where id = 1;
$$;
revoke all on function public.airtable_start_full_sync() from public, anon, authenticated;
grant execute on function public.airtable_start_full_sync() to service_role;

-- Tarea programada: todas las noches a las 2:00 a. m. hora de Colombia
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'airtable-full-sync-nightly';
select cron.schedule(
  'airtable-full-sync-nightly',
  '0 7 * * *',
  $job$ select public.airtable_start_full_sync(); $job$
);

notify pgrst, 'reload schema';

-- Verificación: deben aparecer las dos tareas (cada 5 minutos y la nocturna)
select jobid, jobname, schedule, active
  from cron.job
 where jobname in ('airtable-sync', 'airtable-full-sync-nightly');
