-- =====================================================================
-- PASO 36 — Listados de Qualifications y Applications con miles de clientes
-- Ejecutar en Supabase → SQL Editor. Es idempotente.
--
-- Problema: para mostrar solo los registros de una compañía, la web enviaba en la URL la
-- lista de TODOS los clientes de la compañía. Con más de 5.000 leads importados la URL era
-- demasiado larga y el listado fallaba ("Couldn't load qualifications/applications").
-- Ahora la base de datos filtra por compañía y por búsqueda. Solo las usa el servidor.
-- p_company NULL = todas las compañías (Super Admin en "All companies").
-- =====================================================================

create or replace function public.scoped_qualifications(p_company uuid, p_search text default '')
returns setof public.qualifications
language sql stable security definer set search_path to 'public' as $$
  select q.*
    from public.qualifications q
   where (
           p_company is null
           or (q.user_id is null and q.company_id = p_company)
           or exists (select 1 from public.company_clients cc
                       where cc.company_id = p_company and cc.client_id = q.user_id)
         )
     and (
           coalesce(p_search, '') = ''
           or q.data->>'name' ilike '%' || p_search || '%'
           or q.data->>'last_name' ilike '%' || p_search || '%'
           or q.data->>'email' ilike '%' || p_search || '%'
           or q.data->>'phone' ilike '%' || p_search || '%'
           or exists (select 1 from public.profiles p
                       where p.id = q.user_id
                         and (p.name ilike '%' || p_search || '%' or p.email ilike '%' || p_search || '%'))
         );
$$;

create or replace function public.scoped_applications(p_company uuid, p_search text default '')
returns setof public.applications
language sql stable security definer set search_path to 'public' as $$
  select a.*
    from public.applications a
   where (
           p_company is null
           or exists (select 1 from public.company_clients cc
                       where cc.company_id = p_company and cc.client_id = a.user_id)
         )
     and (
           coalesce(p_search, '') = ''
           or a.data->>'legal_first_name' ilike '%' || p_search || '%'
           or a.data->>'last_name' ilike '%' || p_search || '%'
           or a.data->>'email' ilike '%' || p_search || '%'
           or a.data->>'phone' ilike '%' || p_search || '%'
           or exists (select 1 from public.profiles p
                       where p.id = a.user_id
                         and (p.name ilike '%' || p_search || '%' or p.email ilike '%' || p_search || '%'))
         );
$$;

revoke all on function public.scoped_qualifications(uuid, text) from public, anon, authenticated;
revoke all on function public.scoped_applications(uuid, text) from public, anon, authenticated;
grant execute on function public.scoped_qualifications(uuid, text) to service_role;
grant execute on function public.scoped_applications(uuid, text) to service_role;

-- Para que el filtro por compañía sea rápido
create index if not exists company_clients_company_client_idx
  on public.company_clients (company_id, client_id);

notify pgrst, 'reload schema';

-- Verificación: deben salir 2 filas
select proname from pg_proc where proname in ('scoped_qualifications', 'scoped_applications');
