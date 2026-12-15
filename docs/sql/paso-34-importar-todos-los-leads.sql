-- =====================================================================
-- PASO 34 — Importar TODOS los leads de Airtable ya (tarea temporal)
-- Ejecutar en Supabase → SQL Editor DESPUÉS de publicar el paso 34 en Lovable.
--
-- Crea una tarea que corre CADA MINUTO y solo sincroniza leads, creando hasta 150 cuentas
-- por vez (la tarea normal crea 60 cada 5 minutos). Cuando ya no quedan leads por importar,
-- la tarea se borra sola. La tarea normal de cada 5 minutos y la nocturna siguen igual.
-- Usa la misma clave secreta de la bóveda que la tarea del paso 22b.
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobid) from cron.job where jobname = 'airtable-leads-catchup';

select cron.schedule(
  'airtable-leads-catchup',
  '* * * * *',
  $job$
  do $body$
  declare
    v_pending integer;
  begin
    -- ¿La última sincronización de leads que terminó dejó leads sin importar?
    select pending into v_pending
      from public.airtable_sync_runs
     where trigger = 'leads' and finished_at is not null
     order by started_at desc
     limit 1;
    if coalesce(v_pending, 1) > 0 then
      perform net.http_post(
        url := 'https://jcmrealtygroup.com/api/airtable-sync?only=leads',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets
                             where name = 'airtable_sync_secret' limit 1)
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 120000
      );
    else
      -- Ya se importó todo: la tarea temporal se elimina sola
      perform cron.unschedule('airtable-leads-catchup');
    end if;
  end
  $body$;
  $job$
);

-- Verificación: debe aparecer la tarea 'airtable-leads-catchup' con schedule '* * * * *'
select jobid, jobname, schedule, active
  from cron.job
 where jobname in ('airtable-sync', 'airtable-full-sync-nightly', 'airtable-leads-catchup');

-- ---------------------------------------------------------------------
-- PARA VER EL AVANCE (ejecútalo cuando quieras):
--
-- select started_at, imported as cuentas_creadas, pending as faltan, ok, errors
--   from public.airtable_sync_runs
--  where trigger = 'leads'
--  order by started_at desc
--  limit 10;
--
-- PARA DETENERLA ANTES DE TIEMPO:
--
-- select cron.unschedule('airtable-leads-catchup');
-- ---------------------------------------------------------------------
