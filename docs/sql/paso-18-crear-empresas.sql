-- =====================================================================
-- PASO 18 — Crear empresas y asignarles su dueño (solo Super Admin)
-- Ejecutar UNA vez en Supabase → SQL Editor → Run. Es idempotente.
--
-- * Super Admin crea la empresa (queda activa) con sus roles iniciales
--   (Admin, Manager, Adviser y los personalizados, copiados de las plantillas).
-- * Super Admin asigna un usuario existente como dueño (rol Admin de esa empresa).
--   Ese usuario puede publicar y gestionar SOLO las propiedades y clientes de su empresa.
-- * Todo queda registrado en el Audit log.
-- =====================================================================

-- Módulo de plataforma para el menú (solo Super Admin)
insert into public.modules (key, name, description, path, sort_order, show_in_menu, is_active, platform_only)
values ('companies', 'Companies', 'Create companies and assign their owners (Super Admin only)', '/admin/companies', 94, true, true, true)
on conflict (key) do update set platform_only = true, is_active = true;

-- Crear o editar una empresa
create or replace function public.save_company(p_actor uuid, p_id uuid, p_data jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid := p_id;
  v_name text := trim(coalesce(p_data->>'name', ''));
  v_type text := coalesce(p_data->>'type', 'owner');
  v_status text := coalesce(p_data->>'status', 'active');
  v_slug text;
  n int := 1;
begin
  if not exists (select 1 from public.user_roles where user_id = p_actor and role = 'super_admin') then
    raise exception 'Only Super Admin can manage companies' using errcode = '42501';
  end if;
  if length(v_name) not between 1 and 200 then raise exception 'Enter the company name.'; end if;
  if v_type not in ('owner', 'property_manager', 'brokerage') then raise exception 'Invalid company type'; end if;
  if v_status not in ('pending', 'active', 'suspended') then raise exception 'Invalid company status'; end if;
  if length(coalesce(p_data->>'email', '')) > 254 or length(coalesce(p_data->>'phone', '')) > 32
     or length(coalesce(p_data->>'website', '')) > 300 then
    raise exception 'Invalid contact details';
  end if;

  if v_id is null then
    -- Identificador único a partir del nombre: "acme-properties", "acme-properties-2"...
    v_slug := trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'));
    if v_slug = '' then v_slug := 'company'; end if;
    while exists (select 1 from public.companies where slug = case when n = 1 then v_slug else v_slug || '-' || n end) loop
      n := n + 1;
    end loop;
    if n > 1 then v_slug := v_slug || '-' || n; end if;

    insert into public.companies (name, slug, type, status, email, phone, website, address, city, state, zip_code, created_by)
    values (v_name, v_slug, v_type, v_status, nullif(p_data->>'email', ''), nullif(p_data->>'phone', ''),
            nullif(p_data->>'website', ''), nullif(p_data->>'address', ''), nullif(p_data->>'city', ''),
            nullif(p_data->>'state', ''), nullif(p_data->>'zip_code', ''), p_actor)
    returning id into v_id;

    -- Roles iniciales de la empresa, copiados de las plantillas de la plataforma
    insert into public.company_roles (company_id, slug, name, description, is_active, is_system)
    select v_id, slug, name, description, is_active, is_system
      from public.roles where slug not in ('super_admin', 'client', 'staff')
    on conflict do nothing;
    insert into public.company_role_modules (company_id, role, module_key)
    select v_id, rm.role, rm.module_key
      from public.role_modules rm
      join public.modules m on m.key = rm.module_key and not m.platform_only
     where rm.role not in ('super_admin', 'client', 'staff')
       and exists (select 1 from public.company_roles r where r.company_id = v_id and r.slug = rm.role)
    on conflict do nothing;

    perform public.audit_write(p_actor, v_id, 'company.create', 'company', v_id::text,
      jsonb_build_object('name', v_name, 'type', v_type, 'status', v_status));
  else
    update public.companies
       set name = v_name, type = v_type, status = v_status,
           email = nullif(p_data->>'email', ''), phone = nullif(p_data->>'phone', ''),
           website = nullif(p_data->>'website', ''), address = nullif(p_data->>'address', ''),
           city = nullif(p_data->>'city', ''), state = nullif(p_data->>'state', ''),
           zip_code = nullif(p_data->>'zip_code', ''), updated_at = now()
     where id = v_id;
    if not found then raise exception 'Company not found'; end if;
    perform public.audit_write(p_actor, v_id, 'company.update', 'company', v_id::text,
      jsonb_build_object('name', v_name, 'type', v_type, 'status', v_status));
  end if;
  return v_id;
end $$;
revoke all on function public.save_company(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_company(uuid, uuid, jsonb) to service_role;

-- Asignar el dueño de una empresa (un usuario que ya tiene cuenta)
create or replace function public.set_company_owner(p_actor uuid, p_company uuid, p_user uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare other uuid;
begin
  if not exists (select 1 from public.user_roles where user_id = p_actor and role = 'super_admin') then
    raise exception 'Only Super Admin can assign company owners' using errcode = '42501';
  end if;
  if not exists (select 1 from public.companies where id = p_company) then raise exception 'Company not found'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'User not found'; end if;
  if exists (select 1 from public.user_roles where user_id = p_user and role = 'super_admin') then
    raise exception 'Super Admin cannot belong to a company.';
  end if;
  select company_id into other from public.company_members where user_id = p_user;
  if other is not null and other <> p_company then
    raise exception 'This user already belongs to another company. Remove them from it first.';
  end if;
  if not exists (select 1 from public.company_roles where company_id = p_company and slug = 'admin') then
    insert into public.company_roles (company_id, slug, name, description, is_active, is_system)
    values (p_company, 'admin', 'Admin', 'Full access to the company', true, true);
  end if;

  -- Un solo dueño por empresa
  update public.company_members set is_owner = false where company_id = p_company and user_id <> p_user;
  insert into public.company_members (company_id, user_id, role, is_owner, status)
  values (p_company, p_user, 'admin', true, 'active')
  on conflict (company_id, user_id) do update set role = 'admin', is_owner = true, status = 'active';

  -- Deja de ser cliente: su rol pasa a Admin (de su empresa) y se limpian excepciones
  delete from public.user_roles where user_id = p_user and role <> 'super_admin';
  insert into public.user_roles (user_id, role) values (p_user, 'admin') on conflict do nothing;
  delete from public.user_module_overrides where user_id = p_user;
  delete from public.company_clients where client_id = p_user;

  perform public.audit_write(p_actor, p_company, 'company.owner', 'company', p_company::text,
    jsonb_build_object('owner', p_user));
end $$;
revoke all on function public.set_company_owner(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.set_company_owner(uuid, uuid, uuid) to service_role;

notify pgrst, 'reload schema';
select 'paso 18 listo' as resultado;
