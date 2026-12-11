-- =====================================================================
-- PASO 22c — Cambio de tabla de Airtable (de "Managed Listings" a "Available Aparments")
-- Ejecutar UNA vez en Supabase → SQL Editor → Run, ANTES de subir el código nuevo.
--
-- 1) Detiene la tarea programada (se vuelve a activar con paso-22b al final).
-- 2) Elimina las propiedades que se importaron de "Managed Listings".
--    Las propiedades creadas en la web NO se tocan (solo pierden el vínculo y
--    se crearán en la tabla correcta en la próxima sincronización).
-- 3) Borra los vínculos y el historial de sincronización.
-- =====================================================================

-- 1) Detener la tarea programada, si existe
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'airtable-sync';
  end if;
end $$;

-- 2) Propiedades importadas (su URL termina con el código del registro de Airtable)
drop table if exists airtable_imported;
create temp table airtable_imported as
select l.property_id as id
  from public.airtable_property_links l
  join public.properties p on p.id = l.property_id
 where p.slug like '%-' || lower(right(l.record_id, 6));

select count(*) as propiedades_a_eliminar from airtable_imported;

-- Primero los registros que dependen de esas propiedades (fotos, vistas, etc.)
do $$
declare fk record;
begin
  for fk in
    select c.conrelid::regclass as tbl, a.attname as col
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid = 'public.properties'::regclass
       and c.conrelid <> 'public.airtable_property_links'::regclass
  loop
    execute format('delete from %s where %I in (select id from airtable_imported)', fk.tbl, fk.col);
  end loop;
end $$;

delete from public.properties where id in (select id from airtable_imported);

-- 3) Vínculos e historial
delete from public.airtable_property_links;
delete from public.airtable_sync_runs;
update public.airtable_sync_state set running_since = null where id = 1;
drop table if exists airtable_imported;

select
  (select count(*) from public.properties where status = 'to_edit') as quedan_to_edit,
  (select count(*) from public.airtable_property_links) as vinculos,
  (select count(*) from public.properties) as propiedades_totales;
