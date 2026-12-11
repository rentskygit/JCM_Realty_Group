-- =====================================================================
-- PASO 22b — Tarea programada: sincronizar con Airtable cada 5 minutos
-- Ejecutar en Supabase → SQL Editor DESPUÉS de:
--   1) paso-22-airtable.sql
--   2) guardar la clave secreta en la bóveda (Vault), con el comando que
--      está en las instrucciones (NO la escribas en este archivo).
-- Es idempotente: si la tarea ya existe, la reemplaza.
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobid) from cron.job where jobname = 'airtable-sync';

select cron.schedule(
  'airtable-sync',
  '*/5 * * * *',
  $job$
  select net.http_post(
    url := 'https://jcmrealtygroup.com/api/airtable-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'airtable_sync_secret' limit 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $job$
);

select jobid, jobname, schedule, active from cron.job where jobname = 'airtable-sync';
