-- =====================================================================
-- PASO 15 — Permisos de Clients y propiedad de interés para Advisers
-- Ejecutar UNA vez en Supabase → SQL Editor → Run. Es idempotente.
-- =====================================================================

-- 1. Todos los módulos existen y están activos (así se listan todos en Roles y Users)
insert into public.modules (key, name, description, icon, path, sort_order, show_in_menu, parent_key) values
  ('properties', 'Properties', 'Create, edit and delete properties, photos and view statistics', 'bi-building', '/admin/properties', 20, true, null),
  ('categories', 'Categories', 'Manage property categories', 'bi-tags', '/admin/categories', 30, true, null),
  ('documents_all', 'Client documents — all clients', 'View, upload and delete the documents of every client', 'bi-file-earmark-lock', null, 45, false, 'applications')
on conflict (key) do nothing;
update public.modules set is_active = true where is_active is distinct from true;

-- 2. Admin y Manager tienen acceso a Clients (y a asignar agente). Super Admin siempre.
insert into public.role_modules (role, module_key) values
  ('admin', 'clients'), ('admin', 'clients_assign'),
  ('manager', 'clients'), ('manager', 'clients_assign')
on conflict do nothing;

-- 3. Cambiar SOLO la propiedad de interés de un cliente.
--    Basta con el módulo Clients (lo usan los Advisers, que no pueden cambiar el agente).
create or replace function public.set_client_property(p_actor uuid, p_client_id uuid, p_property_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_module(p_actor, 'clients') then
    raise exception 'Access denied';
  end if;
  if not exists (select 1 from public.user_roles where user_id = p_client_id and role = 'client') then
    raise exception 'The selected user must have the Client role.';
  end if;
  if p_property_id is not null
     and not exists (select 1 from public.properties where id = p_property_id for key share) then
    raise exception 'The selected property does not exist.';
  end if;
  update public.profiles set property_of_interest_id = p_property_id where id = p_client_id;
  if not found then raise exception 'Client not found'; end if;
end $$;
revoke all on function public.set_client_property(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.set_client_property(uuid, uuid, uuid) to service_role;

notify pgrst, 'reload schema';

-- Comprobación: lista de módulos (todos deben decir true)
select key, name, is_active from public.modules order by sort_order, key;
