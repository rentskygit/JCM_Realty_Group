-- =====================================================================
-- PASO 16 — Un solo rol por usuario, permisos compartidos y estados del cliente
-- Ejecutar UNA vez en Supabase → SQL Editor → Run. Es idempotente.
-- =====================================================================

-- ---------------------------------------------------------------------
-- A. UN SOLO ROL POR USUARIO
-- Si hoy alguien tiene varios roles, se deja el de mayor nivel:
-- Super Admin > Admin > Manager > Adviser > (roles personalizados) > Client.
-- ---------------------------------------------------------------------
with ranked as (
  select user_id, role,
         row_number() over (
           partition by user_id
           order by case role when 'super_admin' then 1 when 'admin' then 2 when 'manager' then 3
                              when 'adviser' then 4 when 'client' then 6 else 5 end, role
         ) as n
    from public.user_roles
)
delete from public.user_roles ur
 using ranked r
 where ur.user_id = r.user_id and ur.role = r.role and r.n > 1;

-- ---------------------------------------------------------------------
-- B. PERMISOS COMPARTIDOS ENTRE ROLES Y USUARIOS
-- Se borran las excepciones individuales que dicen lo mismo que el rol
-- (no cambian nada y confundían la pantalla de Users).
-- ---------------------------------------------------------------------
delete from public.user_module_overrides o
 where o.granted = exists (
   select 1 from public.user_roles ur
     join public.role_modules rm on rm.role = ur.role
    where ur.user_id = o.user_id and rm.module_key = o.module_key
 );

-- Desde ahora: al cambiar los permisos de un rol, todos sus usuarios los reciben,
-- y un usuario solo puede tener un rol.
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
      select coalesce(array_agg(module_key), '{}') into old_modules from public.role_modules where role = slug_value;
      delete from public.role_modules where role = slug_value;
      insert into public.role_modules (role, module_key) select slug_value, k from unnest(selected_modules) k;
      -- Permisos compartidos: lo que cambia en el rol se aplica a todos sus usuarios
      -- (se borran las excepciones individuales de esos módulos).
      delete from public.user_module_overrides o
       using public.user_roles ur
       where ur.user_id = o.user_id and ur.role = slug_value
         and o.module_key in (
           select k from unnest(selected_modules) k where not k = any(old_modules)
           union
           select k from unnest(old_modules) k where not k = any(selected_modules)
         );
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
    if cardinality(new_roles) > 1 then
      raise exception 'A user can only have one role';
    end if;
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

-- ---------------------------------------------------------------------
-- C. ESTADOS DEL CLIENTE (trazabilidad)
-- new → qualified → showing → application → approved / rejected → rented
-- ---------------------------------------------------------------------
create table if not exists public.client_pipeline (
  client_id uuid primary key references public.profiles(id) on delete cascade,
  status text not null default 'new'
    check (status in ('new', 'qualified', 'showing', 'application', 'approved', 'rejected', 'rented')),
  rented_property_id uuid references public.properties(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
create index if not exists client_pipeline_property_idx on public.client_pipeline (rented_property_id);

create table if not exists public.client_status_events (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  status text not null,
  property_id uuid references public.properties(id) on delete set null,
  changed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists client_status_events_client_idx on public.client_status_events (client_id, created_at desc);
create index if not exists client_status_events_property_idx on public.client_status_events (property_id);

alter table public.client_pipeline enable row level security;
alter table public.client_status_events enable row level security;
revoke all on public.client_pipeline, public.client_status_events from anon, authenticated;
grant all on public.client_pipeline, public.client_status_events to service_role;
-- (Sin políticas para usuarios: se leen y cambian solo desde el servidor.)

-- Orden de los estados
create or replace function public.client_status_rank(p_status text)
returns int language sql immutable as $$
  select case p_status when 'new' then 0 when 'qualified' then 1 when 'showing' then 2
                       when 'application' then 3 when 'approved' then 4 when 'rejected' then 4
                       when 'rented' then 5 else 0 end
$$;

-- Estado según lo que el cliente ya hizo en la web
create or replace function public.client_derived_status(p_client uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from public.applications where user_id = p_client) then 'application'
    when exists (select 1 from public.showings where user_id = p_client and coalesce(status, '') <> 'cancelled')
      or exists (select 1 from public.qualifications where user_id = p_client and data->>'schedule_now' = 'Yes')
      then 'showing'
    when exists (select 1 from public.qualifications where user_id = p_client) then 'qualified'
    else 'new'
  end
$$;
revoke execute on function public.client_derived_status(uuid) from public, anon, authenticated;
grant execute on function public.client_derived_status(uuid) to service_role;

-- Avanza el estado automáticamente (nunca lo baja, ni toca aprobado/rechazado/rentado)
create or replace function public.bump_client_status(p_client uuid)
returns void language plpgsql security definer set search_path = public as $$
declare derived text := public.client_derived_status(p_client); current_status text;
begin
  if p_client is null
     or not exists (select 1 from public.user_roles where user_id = p_client and role = 'client') then
    return;
  end if;
  select status into current_status from public.client_pipeline where client_id = p_client;
  if current_status is null then
    insert into public.client_pipeline (client_id, status) values (p_client, derived)
    on conflict (client_id) do nothing;
    if derived <> 'new' then
      insert into public.client_status_events (client_id, status) values (p_client, derived);
    end if;
  elsif current_status not in ('approved', 'rejected', 'rented')
        and public.client_status_rank(derived) > public.client_status_rank(current_status) then
    update public.client_pipeline set status = derived, updated_at = now(), updated_by = null
     where client_id = p_client;
    insert into public.client_status_events (client_id, status) values (p_client, derived);
  end if;
end $$;
revoke execute on function public.bump_client_status(uuid) from public, anon, authenticated;
grant execute on function public.bump_client_status(uuid) to service_role;

create or replace function public.trg_bump_client_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.bump_client_status(new.user_id);
  return new;
end $$;

drop trigger if exists bump_status_qualifications on public.qualifications;
create trigger bump_status_qualifications after insert or update on public.qualifications
  for each row execute function public.trg_bump_client_status();
drop trigger if exists bump_status_showings on public.showings;
create trigger bump_status_showings after insert on public.showings
  for each row execute function public.trg_bump_client_status();
drop trigger if exists bump_status_applications on public.applications;
create trigger bump_status_applications after insert on public.applications
  for each row execute function public.trg_bump_client_status();

-- Estado inicial de los clientes que ya existen
insert into public.client_pipeline (client_id, status)
select ur.user_id, public.client_derived_status(ur.user_id)
  from public.user_roles ur
 where ur.role = 'client'
on conflict (client_id) do nothing;

-- Las propiedades pueden quedar en estado "rented"
do $$
declare c record;
begin
  for c in
    select conname, pg_get_constraintdef(oid) as def
      from pg_constraint
     where conrelid = 'public.properties'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%status%'
  loop
    if c.def not ilike '%rented%' then
      execute format('alter table public.properties drop constraint %I', c.conname);
    end if;
  end loop;
end $$;

-- Cambiar el estado de un cliente desde Clients (y asignar la renta)
create or replace function public.set_client_status(p_actor uuid, p_client_id uuid, p_status text, p_property_id uuid)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare old_row public.client_pipeline; other uuid;
begin
  if not public.has_module(p_actor, 'clients') then raise exception 'Access denied'; end if;
  if p_status not in ('new', 'qualified', 'showing', 'application', 'approved', 'rejected', 'rented') then
    raise exception 'Invalid status';
  end if;
  if not exists (select 1 from public.user_roles where user_id = p_client_id and role = 'client') then
    raise exception 'The selected user must have the Client role.';
  end if;
  perform pg_advisory_xact_lock(hashtext('client_pipeline'));
  select * into old_row from public.client_pipeline where client_id = p_client_id;

  if p_status = 'rented' then
    if p_property_id is null then raise exception 'Select the property that was rented.'; end if;
    if not exists (select 1 from public.properties where id = p_property_id for update) then
      raise exception 'The selected property does not exist.';
    end if;
    select client_id into other from public.client_pipeline
     where rented_property_id = p_property_id and status = 'rented' and client_id <> p_client_id;
    if other is not null then raise exception 'This property is already rented by another client.'; end if;
  end if;

  -- Si dejaba una propiedad rentada, esa propiedad vuelve a estar disponible
  if old_row.status = 'rented' and old_row.rented_property_id is not null
     and (p_status <> 'rented' or old_row.rented_property_id <> p_property_id) then
    update public.properties set status = 'active'
     where id = old_row.rented_property_id and status = 'rented';
  end if;

  if p_status = 'rented' then
    update public.properties set status = 'rented' where id = p_property_id;
  end if;

  insert into public.client_pipeline (client_id, status, rented_property_id, updated_at, updated_by)
  values (p_client_id, p_status, case when p_status = 'rented' then p_property_id end, now(), p_actor)
  on conflict (client_id) do update
    set status = excluded.status, rented_property_id = excluded.rented_property_id,
        updated_at = now(), updated_by = p_actor;
  insert into public.client_status_events (client_id, status, property_id, changed_by)
  values (p_client_id, p_status, case when p_status = 'rented' then p_property_id end, p_actor);
  return jsonb_build_object('status', p_status);
end $$;
revoke all on function public.set_client_status(uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.set_client_status(uuid, uuid, text, uuid) to service_role;

-- Lista de Clients con el estado nuevo (misma firma que la anterior)
create or replace function public.list_clients_page(p_actor uuid, p_search text default '', p_status text default 'all', p_agent text default 'all', p_property text default 'all', p_page integer default 1)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare result jsonb;
begin
  if not public.has_module(p_actor, 'clients') then raise exception 'Access denied'; end if;
  if length(p_search) > 100 or p_page < 1 or p_page > 100000
     or p_status not in ('all', 'new', 'qualified', 'showing', 'application', 'approved', 'rejected', 'rented') then
    raise exception 'Invalid filters';
  end if;
  if p_agent not in ('all', 'unassigned') then perform p_agent::uuid; end if;
  if p_property not in ('all', 'unassigned') then perform p_property::uuid; end if;
  with clients as (
    select p.id, p.name, p.email,
           coalesce(nullif(trim(p.phone), ''), nullif(trim(q.data->>'phone'), ''), nullif(trim(a.data->>'phone'), '')) as phone,
           p.assigned_adviser_id, p.property_of_interest_id, q.id as qualification_id, a.id as application_id,
           coalesce(cp.status, public.client_derived_status(p.id)) as status,
           case when pr.id is null then null else jsonb_build_object('id', pr.id, 'address', pr.address, 'unit_type', pr.unit_type, 'city', pr.city) end as property,
           case when agent.id is null then null else jsonb_build_object('id', agent.id, 'name', agent.name) end as agent,
           case when rp.id is null or cp.status <> 'rented' then null
                else jsonb_build_object('id', rp.id, 'address', rp.address, 'unit_type', rp.unit_type, 'city', rp.city) end as rented_property
      from public.profiles p
      left join lateral (select qq.id, qq.data from public.qualifications qq where qq.user_id = p.id order by qq.updated_at desc nulls last limit 1) q on true
      left join lateral (select ap.id, ap.data from public.applications ap where ap.user_id = p.id order by ap.updated_at desc nulls last, ap.id limit 1) a on true
      left join public.client_pipeline cp on cp.client_id = p.id
      left join public.properties pr on pr.id = p.property_of_interest_id
      left join public.properties rp on rp.id = cp.rented_property_id
      left join public.profiles agent on agent.id = p.assigned_adviser_id
     where exists (select 1 from public.user_roles ur where ur.user_id = p.id and ur.role = 'client')
       and (p_search = '' or position(lower(p_search) in lower(coalesce(p.name, ''))) > 0 or position(lower(p_search) in lower(coalesce(p.email, ''))) > 0)
       and (p_agent = 'all' or (p_agent = 'unassigned' and p.assigned_adviser_id is null) or p.assigned_adviser_id::text = p_agent)
       and (p_property = 'all' or (p_property = 'unassigned' and p.property_of_interest_id is null) or p.property_of_interest_id::text = p_property)
  ), filtered as (select * from clients where p_status = 'all' or status = p_status),
     paged as (select * from filtered order by name nulls last, id limit 20 offset (p_page - 1) * 20)
  select jsonb_build_object('rows', coalesce((select jsonb_agg(to_jsonb(paged)) from paged), '[]'::jsonb),
                            'total', (select count(*) from filtered)) into result;
  return result;
end $$;
revoke all on function public.list_clients_page(uuid, text, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.list_clients_page(uuid, text, text, text, text, integer) to service_role;

notify pgrst, 'reload schema';

-- Comprobación: usuarios con más de un rol (debe salir 0) y clientes por estado
select 'users with more than one role' as check, count(*)::text as value
  from (select user_id from public.user_roles group by user_id having count(*) > 1) x
union all
select 'clients ' || status, count(*)::text from public.client_pipeline group by status;
