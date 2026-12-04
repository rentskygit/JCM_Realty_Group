-- =====================================================================
-- PASO 8 — Permisos editables (roles y usuarios), Properties/Categories
-- como módulos asignables. (El chatbot, el mapa y el traductor no
-- necesitan cambios en la base de datos.)
-- Ejecutar UNA vez en Supabase → SQL Editor → Run. Es idempotente.
-- =====================================================================

-- 1. Properties y Categories pasan a ser módulos que se pueden asignar
insert into public.modules (key, name, description, icon, path, sort_order, show_in_menu) values
  ('properties', 'Properties', 'Create, edit and delete properties, photos and view statistics', 'bi-building', '/admin/properties', 20, true),
  ('categories', 'Categories', 'Manage property categories', 'bi-tags', '/admin/categories', 30, true)
on conflict (key) do nothing;

-- 2. El rol Admin arranca con TODOS los módulos (antes los tenía fijos por código).
--    Desde ahora se pueden quitar desde Roles & Permissions.
insert into public.role_modules (role, module_key)
select 'admin', m.key from public.modules m
on conflict do nothing;

-- 3. Permisos: solo Super Admin tiene todo siempre. Los demás roles (incluido Admin)
--    usan sus módulos asignados, y las excepciones por usuario pueden quitar o dar módulos.
create or replace function public.has_module(_uid uuid, _module text)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select (_uid = auth.uid() or auth.role() = 'service_role')
     and (
       exists (select 1 from public.user_roles ur where ur.user_id = _uid and ur.role = 'super_admin')
       or (
         exists (select 1 from public.modules m where m.key = _module and m.is_active)
         and coalesce(
           (select o.granted from public.user_module_overrides o
             where o.user_id = _uid and o.module_key = _module),
           exists (select 1
                     from public.user_roles ur
                     join public.roles r         on r.slug = ur.role and r.is_active
                     join public.role_modules rm on rm.role = ur.role
                    where ur.user_id = _uid and rm.module_key = _module)
           or (_module = 'showings_all'
               and exists (select 1 from public.profiles p
                            where p.id = _uid and p.can_view_all_showings is true))
         )
       )
     );
$$;
revoke execute on function public.has_module(uuid, text) from public, anon;
grant execute on function public.has_module(uuid, text) to authenticated, service_role;

-- 4. Gestión de roles y usuarios:
--    * Admin ya es editable en Roles (solo lo editan administradores). Super Admin no se edita.
--    * Al cambiar los roles de un usuario, sus permisos arrancan con los del rol y se pueden
--      quitar o agregar en el mismo guardado (ya no se pierden las excepciones elegidas).
--    * Un Admin también puede tener permisos quitados individualmente.
create or replace function public.manage_access(p_actor uuid, p_action text, p_data jsonb)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  target uuid; slug_value text; old_roles text[]; new_roles text[];
  selected_modules text[]; base_modules text[]; old_modules text[];
  actor_admin boolean; actor_super boolean; affected uuid[]; member uuid;
  role_row public.roles; full_access boolean;
begin
  if auth.role() <> 'service_role' then raise exception 'Forbidden' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(918273645);
  actor_admin := public.is_admin(p_actor);
  actor_super := public.has_role(p_actor, 'super_admin');

  if p_action in ('save_role', 'delete_role') then
    if not public.has_module(p_actor, 'roles') then
      raise exception 'Roles access required' using errcode = '42501';
    end if;
    slug_value := p_data->>'slug';
    select * into role_row from public.roles where slug = slug_value;

    if p_action = 'delete_role' then
      if not found then raise exception 'Role not found'; end if;
      if role_row.is_system then raise exception 'System roles cannot be deleted'; end if;
      select coalesce(array_agg(user_id), '{}') into affected from public.user_roles where role = slug_value;
      delete from public.user_roles where role = slug_value;
      foreach member in array affected loop
        insert into public.user_roles (user_id, role)
        select member, 'client' where not exists (select 1 from public.user_roles where user_id = member)
        on conflict do nothing;
        delete from public.user_module_overrides where user_id = member;
      end loop;
      delete from public.roles where slug = slug_value;
      return jsonb_build_object('slug', slug_value);
    end if;

    if p_data->>'name' is null or length(trim(p_data->>'name')) not between 1 and 100
       or length(coalesce(p_data->>'description', '')) > 2000 then
      raise exception 'Invalid role details';
    end if;
    select coalesce(array_agg(distinct value), '{}') into selected_modules
      from jsonb_array_elements_text(coalesce(p_data->'modules', '[]'));
    if exists (select 1 from unnest(selected_modules) k where not exists (select 1 from public.modules where key = k)) then
      raise exception 'Unknown module';
    end if;
    if slug_value = 'admin' and not actor_admin then
      raise exception 'Only administrators can change the Admin role' using errcode = '42501';
    end if;
    if not actor_admin and exists (
      select 1 from unnest(selected_modules) k
       where k in ('users', 'roles', 'properties', 'categories')
         and not exists (select 1 from public.role_modules where role = slug_value and module_key = k)
    ) then
      raise exception 'Only administrators can grant Users, Roles, Properties or Categories access' using errcode = '42501';
    end if;

    if coalesce((p_data->>'create')::boolean, false) then
      if slug_value !~ '^[a-z0-9_]+$' or length(slug_value) > 100 then raise exception 'Invalid role slug'; end if;
      insert into public.roles (slug, name, description, is_active)
      values (slug_value, trim(p_data->>'name'), p_data->>'description', (p_data->>'active')::boolean);
    else
      if role_row.slug is null then raise exception 'Role not found'; end if;
      update public.roles
         set name = trim(p_data->>'name'), description = p_data->>'description',
             is_active = case when slug_value in ('admin', 'super_admin', 'client') then true
                              else (p_data->>'active')::boolean end
       where slug = slug_value;
    end if;

    if slug_value <> 'super_admin' then
      delete from public.role_modules where role = slug_value;
      insert into public.role_modules (role, module_key) select slug_value, k from unnest(selected_modules) k;
    end if;
    return jsonb_build_object('slug', slug_value);

  elsif p_action in ('save_user', 'delete_user', 'validate_user') then
    if not public.has_module(p_actor, 'users') then
      raise exception 'Users access required' using errcode = '42501';
    end if;
    target := (p_data->>'id')::uuid;
    select coalesce(array_agg(role), '{}') into old_roles from public.user_roles where user_id = target;

    if p_action = 'delete_user' then
      if target = p_actor then raise exception 'You cannot delete yourself' using errcode = '42501'; end if;
      if 'super_admin' = any(old_roles) and not actor_super then raise exception 'Only a Super Admin can remove Super Admin' using errcode = '42501'; end if;
      if 'admin' = any(old_roles) and not actor_admin then raise exception 'Only administrators can remove Admin' using errcode = '42501'; end if;
      if 'super_admin' = any(old_roles) and (select count(distinct user_id) from public.user_roles where role = 'super_admin') <= 1 then
        raise exception 'The last Super Admin cannot be removed';
      end if;
      if exists (select 1 from public.qualifications where user_id = target) then raise exception 'Cannot delete: user has qualifications'; end if;
      if exists (select 1 from public.applications where user_id = target) then raise exception 'Cannot delete: user has applications'; end if;
      if exists (select 1 from public.showings where user_id = target) then raise exception 'Cannot delete: user has showings'; end if;
      update public.profiles set assigned_adviser_id = null where assigned_adviser_id = target;
      delete from public.user_module_overrides where user_id = target;
      delete from public.user_roles where user_id = target;
      delete from public.profiles where id = target;
      return jsonb_build_object('id', target);
    end if;

    if not exists (select 1 from public.profiles where id = target) then raise exception 'User profile not found'; end if;
    select coalesce(array_agg(distinct value order by value), '{}') into new_roles
      from jsonb_array_elements_text(coalesce(p_data->'roles', '[]'));
    if cardinality(new_roles) = 0 then new_roles := array['client']; end if;
    if exists (select 1 from unnest(new_roles) r
                where not exists (select 1 from public.roles where slug = r and (is_active or r = any(old_roles)))) then
      raise exception 'Select active roles';
    end if;
    if ('super_admin' = any(old_roles)) is distinct from ('super_admin' = any(new_roles)) and not actor_super then
      raise exception 'Only a Super Admin can assign or remove Super Admin' using errcode = '42501';
    end if;
    if ('admin' = any(old_roles)) is distinct from ('admin' = any(new_roles)) and not actor_admin then
      raise exception 'Only administrators can assign or remove Admin' using errcode = '42501';
    end if;
    if target = p_actor and (('admin' = any(old_roles) and not 'admin' = any(new_roles))
                             or ('super_admin' = any(old_roles) and not 'super_admin' = any(new_roles))) then
      raise exception 'You cannot remove your own administrator roles' using errcode = '42501';
    end if;
    if 'super_admin' = any(old_roles) and not 'super_admin' = any(new_roles)
       and (select count(distinct user_id) from public.user_roles where role = 'super_admin') <= 1 then
      raise exception 'The last Super Admin cannot be removed';
    end if;

    full_access := 'super_admin' = any(new_roles);
    select coalesce(array_agg(m.key), '{}') into old_modules from public.modules m where public.has_module(target, m.key);
    select coalesce(array_agg(m.key), '{}') into base_modules
      from public.modules m
     where m.is_active and (
       exists (select 1 from public.role_modules rm join public.roles r on r.slug = rm.role and r.is_active
                where rm.role = any(new_roles) and rm.module_key = m.key)
       or (m.key = 'showings_all' and exists (select 1 from public.profiles where id = target and can_view_all_showings is true))
     );
    select coalesce(array_agg(distinct value), '{}') into selected_modules
      from jsonb_array_elements_text(coalesce(p_data->'modules', '[]'));

    if not full_access then
      if exists (select 1 from unnest(selected_modules) k where not exists (select 1 from public.modules where key = k and is_active)) then
        raise exception 'Select active modules';
      end if;
      if not actor_admin and exists (
        select 1 from unnest(selected_modules) k
         where k in ('users', 'roles', 'properties', 'categories') and not k = any(old_modules)
      ) then
        raise exception 'Only administrators can grant Users, Roles, Properties or Categories access' using errcode = '42501';
      end if;
      if target = p_actor and exists (
        select 1 from unnest(array['users', 'roles']) k where k = any(old_modules) and not k = any(selected_modules)
      ) then
        raise exception 'You cannot remove your own Users or Roles access' using errcode = '42501';
      end if;
    end if;

    if length(trim(coalesce(p_data->>'name', ''))) not between 1 and 100
       or length(coalesce(p_data->>'phone', '')) > 32 or length(coalesce(p_data->>'email', '')) > 254 then
      raise exception 'Invalid user details';
    end if;
    if p_action = 'validate_user' then return jsonb_build_object('id', target); end if;

    update public.profiles set name = trim(p_data->>'name'), email = p_data->>'email', phone = p_data->>'phone' where id = target;
    delete from public.user_module_overrides where user_id = target;
    delete from public.user_roles where user_id = target and not role = any(new_roles);
    insert into public.user_roles (user_id, role) select target, r from unnest(new_roles) r on conflict do nothing;
    if not full_access then
      -- Solo se guardan las diferencias con lo que dan los roles
      insert into public.user_module_overrides (user_id, module_key, granted)
      select target, m.key, m.key = any(selected_modules)
        from public.modules m
       where m.is_active and (m.key = any(base_modules)) is distinct from (m.key = any(selected_modules));
    end if;
    return jsonb_build_object('id', target, 'overridesReset', false);
  else
    raise exception 'Unknown operation';
  end if;
end $$;
revoke execute on function public.manage_access(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.manage_access(uuid, text, jsonb) to service_role;

-- 5. Quien tenga el módulo Properties / Categories puede trabajar con esas tablas
--    (se suma a las políticas existentes; no se quita nada).
drop policy if exists properties_module_read on public.properties;
create policy properties_module_read on public.properties for select to authenticated
  using (public.has_module(auth.uid(), 'properties'));
drop policy if exists properties_module_write on public.properties;
create policy properties_module_write on public.properties for all to authenticated
  using (public.has_module(auth.uid(), 'properties'))
  with check (public.has_module(auth.uid(), 'properties'));

drop policy if exists images_module_write on public.property_images;
create policy images_module_write on public.property_images for all to authenticated
  using (public.has_module(auth.uid(), 'properties'))
  with check (public.has_module(auth.uid(), 'properties'));
drop policy if exists videos_module_write on public.property_videos;
create policy videos_module_write on public.property_videos for all to authenticated
  using (public.has_module(auth.uid(), 'properties'))
  with check (public.has_module(auth.uid(), 'properties'));
drop policy if exists amenities_module_write on public.property_amenities;
create policy amenities_module_write on public.property_amenities for all to authenticated
  using (public.has_module(auth.uid(), 'properties'))
  with check (public.has_module(auth.uid(), 'properties'));
drop policy if exists utilities_module_write on public.property_utilities;
create policy utilities_module_write on public.property_utilities for all to authenticated
  using (public.has_module(auth.uid(), 'properties'))
  with check (public.has_module(auth.uid(), 'properties'));
drop policy if exists views_module_read on public.property_views;
create policy views_module_read on public.property_views for select to authenticated
  using (public.has_module(auth.uid(), 'properties'));

drop policy if exists categories_module_write on public.property_categories;
create policy categories_module_write on public.property_categories for all to authenticated
  using (public.has_module(auth.uid(), 'categories'))
  with check (public.has_module(auth.uid(), 'categories'));
drop policy if exists categories_module_read on public.property_categories;
create policy categories_module_read on public.property_categories for select to authenticated
  using (public.has_module(auth.uid(), 'categories') or public.has_module(auth.uid(), 'properties'));

drop policy if exists "Module read property media" on storage.objects;
create policy "Module read property media" on storage.objects for select to authenticated
  using (bucket_id = 'property-media' and public.has_module(auth.uid(), 'properties'));
drop policy if exists "Module insert property media" on storage.objects;
create policy "Module insert property media" on storage.objects for insert to authenticated
  with check (bucket_id = 'property-media' and public.has_module(auth.uid(), 'properties'));
drop policy if exists "Module update property media" on storage.objects;
create policy "Module update property media" on storage.objects for update to authenticated
  using (bucket_id = 'property-media' and public.has_module(auth.uid(), 'properties'))
  with check (bucket_id = 'property-media' and public.has_module(auth.uid(), 'properties'));
drop policy if exists "Module delete property media" on storage.objects;
create policy "Module delete property media" on storage.objects for delete to authenticated
  using (bucket_id = 'property-media' and public.has_module(auth.uid(), 'properties'));
