-- =====================================================================
-- PASO 28d — Destrabar la sincronización de qualifications
-- Ejecutar en Supabase → SQL Editor → Run, DESPUÉS de publicar el paso 28d en Lovable.
-- Si una sincronización se corta, el candado ahora se libera a los 4 minutos (antes 10).
-- No cambia datos ni permisos.
-- =====================================================================
create or replace function public.airtable_qualifications_begin() returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare v boolean;
begin
  update public.airtable_qualifications_state
     set running_since = now()
   where id = 1 and (running_since is null or running_since < now() - interval '4 minutes')
  returning true into v;
  return coalesce(v, false);
end $$;
revoke all on function public.airtable_qualifications_begin() from public, anon, authenticated;
grant execute on function public.airtable_qualifications_begin() to service_role;

-- Libera el candado que quedó trabado
update public.airtable_qualifications_state set running_since = null where id = 1;

-- Las ejecuciones que se cortaron quedan marcadas como fallidas
update public.airtable_sync_runs
   set finished_at = now(), ok = false,
       errors = '["The sync was cut off before finishing (timeout)."]'::jsonb
 where trigger = 'qualifications' and finished_at is null and started_at < now() - interval '4 minutes';

-- Estado actual
select (select count(*) from public.airtable_qualification_links) as qualifications_vinculadas,
       (select import_done from public.airtable_qualifications_state where id = 1) as importacion_terminada;
