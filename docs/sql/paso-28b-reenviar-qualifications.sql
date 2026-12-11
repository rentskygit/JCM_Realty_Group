-- =====================================================================
-- PASO 28b — Reenviar a Airtable las qualifications editadas en la web
-- Ejecutar en Supabase → SQL Editor → Run DESPUÉS de publicar el paso 28 en Lovable.
-- Solo marca como "pendientes de enviar" las qualifications que alguien editó en la web,
-- para que la próxima sincronización (máx. 5 minutos) envíe a Airtable sus datos completos.
-- No borra ni cambia datos.
-- =====================================================================
update public.airtable_qualification_links l
   set web_hash = null
  from public.qualifications q
 where q.id = l.qualification_id
   and q.last_edited_by is not null;

select count(*) as qualifications_por_reenviar
  from public.airtable_qualification_links
 where web_hash is null;
