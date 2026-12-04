-- =====================================================================
-- PASO 11 — Ajuste de seguridad
-- Ejecutar UNA vez en Supabase → SQL Editor → Run. Es idempotente.
--
-- Problema: estas 4 políticas antiguas dejan que CUALQUIER Admin o Adviser lea y
-- modifique TODOS los showings, qualifications y applications directamente por la
-- API de Supabase (saltándose los permisos de Roles & Permissions). Un adviser con
-- el módulo Showings quitado igual podía ver todo usando su sesión.
--
-- La web no las necesita: las pantallas del staff trabajan desde el servidor
-- validando los permisos de cada usuario. Los clientes siguen viendo lo suyo
-- (sus políticas propias no se tocan) y el staff sigue con las políticas por
-- módulo (qual_module_all, apps_module_all y el acceso del servidor).
-- =====================================================================

drop policy if exists showings_admin_all on public.showings;
drop policy if exists apps_staff_all on public.applications;
drop policy if exists qual_staff_all on public.qualifications;
drop policy if exists qual_walkin_insert on public.qualifications;

-- Revisión: lista las políticas que quedan en estas tablas (para enviármela).
select tablename, policyname, cmd, roles::text, qual
  from pg_policies
 where schemaname = 'public'
   and tablename in ('showings', 'applications', 'qualifications', 'profiles', 'user_roles')
 order by tablename, policyname;
