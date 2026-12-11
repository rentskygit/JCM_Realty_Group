-- =====================================================================
-- PASO 19 — JCM opera la trazabilidad de clientes para las compañías socias
-- Ejecutar UNA vez en Supabase → SQL Editor → Run (después del paso 18). Es idempotente.
--
-- * JCM Realty Group es la empresa OPERADORA: su equipo trabaja los clientes
--   (calificación, showings, aplicaciones) sobre las propiedades de TODAS las empresas.
-- * Las compañías socias (owners / property managers) solo publican sus propiedades,
--   revisan las aplicaciones que JCM les envía (aprobar / rechazar) y ven la
--   trazabilidad de sus propiedades. No ven clientes ni datos de otras empresas.
-- * Al crear una empresa se elige su dueño en el mismo paso.
-- =====================================================================

-- ---------- 1. Empresa operadora y módulos de compañías socias ----------
alter table public.companies add column if not exists is_operator boolean not null default false;
update public.companies set is_operator = true where receives_new_clients and not is_operator;
create unique index if not exists companies_one_operator on public.companies (is_operator) where is_operator;

alter table public.modules add column if not exists partner_allowed boolean not null default false;
insert into public.modules (key, name, description, path, sort_order, show_in_menu, is_active, platform_only)
values ('owner_reviews', 'Application reviews', 'Approve or reject the applications JCM sends for your properties', '/admin/owner-reviews', 60, true, true, false),
       ('company_activity', 'Company activity', 'Traceability of everything that happens with your properties', '/admin/company-activity', 61, true, true, false)
on conflict (key) do update set is_active = true, platform_only = false, path = excluded.path;
update public.modules set partner_allowed = (key in ('properties', 'categories', 'owner_reviews', 'company_activity'));

-- El rol Admin de cada empresa (y de las plantillas) incluye los módulos nuevos
insert into public.role_modules (role, module_key)
select 'admin', k from unnest(array['owner_reviews', 'company_activity']) k
on conflict do nothing;
insert into public.company_role_modules (company_id, role, module_key)
select r.company_id, r.slug, k
  from public.company_roles r cross join unnest(array['owner_reviews', 'company_activity']) k
 where r.slug = 'admin'
on conflict do nothing;

-- Empresa operadora (JCM). Si no hay ninguna, cada propiedad trabaja en su propia empresa.
create or replace function public.operator_company() returns uuid
language sql stable security definer set search_path to 'public' as $$
  select id from public.companies where is_operator order by created_at limit 1;
$$;

-- Empresa donde se trabaja a los clientes de una propiedad: la operadora (JCM)
-- para las propiedades de las compañías socias; la propia para las de JCM.
create or replace function public.work_company(_property uuid) returns uuid
language sql stable security definer set search_path to 'public' as $$
  select case when c.is_operator then c.id else coalesce(public.operator_company(), c.id) end
    from public.properties p join public.companies c on c.id = p.company_id
   where p.id = _property;
$$;
revoke all on function public.operator_company(), public.work_company(uuid) from public, anon;
grant execute on function public.operator_company(), public.work_company(uuid) to authenticated, service_role;

-- ---------- 2. Permisos: las compañías socias solo usan sus módulos ----------
create or replace function public.has_module(_uid uuid, _module text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select (_uid = auth.uid() or auth.role() = 'service_role') and (
    exists (select 1 from public.user_roles ur where ur.user_id = _uid and ur.role = 'super_admin')
    or exists (
      select 1
        from public.company_members cm
        join public.companies c on c.id = cm.company_id
        join public.modules m on m.key = _module and m.is_active and not m.platform_only
       where cm.user_id = _uid and cm.status = 'active' and c.status <> 'suspended'
         and (c.is_operator or m.partner_allowed)
         and (cm.role = 'admin' or cm.is_owner
              or coalesce(
                   (select o.granted from public.user_module_overrides o where o.user_id = _uid and o.module_key = _module),
                   exists (select 1 from public.company_roles r
                             join public.company_role_modules rm on rm.company_id = r.company_id and rm.role = r.slug
                            where r.company_id = cm.company_id and r.slug = cm.role and r.is_active and rm.module_key = _module)
                   or (_module = 'showings_all' and exists (select 1 from public.profiles p where p.id = _uid and p.can_view_all_showings is true))))
    ));
$$;

-- ---------- 3. Los clientes y showings de propiedades de socias los trabaja JCM ----------
create or replace function public.client_action_company(p_actor uuid, p_company uuid, p_client uuid, p_property uuid) returns uuid
language plpgsql stable security definer set search_path to 'public' as $$
declare v uuid; n integer;
begin
  v := public.resolve_actor_company(p_actor, p_company);
  if v is null and p_property is not null then
    select public.work_company(id) into v from public.properties where id = p_property;
  end if;
  if v is null then
    select count(*), (array_agg(company_id))[1] into n, v from public.company_clients where client_id = p_client;
    if n <> 1 then v := null; end if;
  end if;
  if v is null then raise exception 'Select a company first.'; end if;
  return v;
end $$;
create or replace function public.set_client_status(p_actor uuid, p_client_id uuid, p_status text, p_property_id uuid, p_company uuid default null)
returns jsonb language plpgsql set search_path to 'public' as $$
declare old_row public.client_pipeline; other uuid; v_company uuid;
begin
  if not public.has_module(p_actor, 'clients') then raise exception 'Access denied'; end if;
  if p_status not in ('new', 'qualified', 'showing', 'application', 'approved', 'rejected', 'rented') then
    raise exception 'Invalid status';
  end if;
  if not exists (select 1 from public.user_roles where user_id = p_client_id and role = 'client') then
    raise exception 'The selected user must have the Client role.';
  end if;
  v_company := public.client_action_company(p_actor, p_company, p_client_id, case when p_status = 'rented' then p_property_id end);
  if not exists (select 1 from public.company_clients where company_id = v_company and client_id = p_client_id) then
    raise exception 'Client not found';
  end if;
  perform pg_advisory_xact_lock(hashtext('client_pipeline'));
  select * into old_row from public.client_pipeline where company_id = v_company and client_id = p_client_id;

  if p_status = 'rented' then
    if p_property_id is null then raise exception 'Select the property that was rented.'; end if;
    if not exists (select 1 from public.properties where id = p_property_id and public.work_company(id) = v_company for update) then
      raise exception 'The selected property does not exist.';
    end if;
    select client_id into other from public.client_pipeline
     where rented_property_id = p_property_id and status = 'rented'
       and not (company_id = v_company and client_id = p_client_id);
    if other is not null then raise exception 'This property is already rented by another client.'; end if;
  end if;

  if old_row.status = 'rented' and old_row.rented_property_id is not null
     and (p_status <> 'rented' or old_row.rented_property_id <> p_property_id) then
    update public.properties set status = 'active'
     where id = old_row.rented_property_id and status = 'rented';
  end if;

  if p_status = 'rented' then
    update public.properties set status = 'rented' where id = p_property_id;
  end if;

  insert into public.client_pipeline (company_id, client_id, status, rented_property_id, updated_at, updated_by)
  values (v_company, p_client_id, p_status, case when p_status = 'rented' then p_property_id end, now(), p_actor)
  on conflict (company_id, client_id) do update
    set status = excluded.status, rented_property_id = excluded.rented_property_id,
        updated_at = now(), updated_by = p_actor;
  insert into public.client_status_events (company_id, client_id, status, property_id, changed_by)
  values (v_company, p_client_id, p_status, case when p_status = 'rented' then p_property_id end, p_actor);
  if p_status in ('approved', 'rejected', 'rented')
     or exists (select 1 from public.user_roles where user_id = p_actor and role = 'super_admin') then
    perform public.audit_write(p_actor, v_company, 'client.status', 'client', p_client_id::text,
      jsonb_build_object('status', p_status, 'previous', old_row.status, 'property_id', p_property_id));
  end if;
  return jsonb_build_object('status', p_status);
end $$;
create or replace function public.release_property_rental(p_actor uuid, p_property_id uuid, p_new_status text)
returns jsonb language plpgsql set search_path to 'public' as $$
declare client uuid; rented_at timestamptz; previous text; v_company uuid; v_owner uuid;
begin
  if not public.has_module(p_actor, 'properties') then raise exception 'Access denied'; end if;
  if p_new_status not in ('active', 'inactive') then raise exception 'Invalid property status'; end if;
  select company_id, public.work_company(id) into v_owner, v_company from public.properties where id = p_property_id;
  if v_company is null then raise exception 'Property not found'; end if;
  if not (exists (select 1 from public.user_roles where user_id = p_actor and role = 'super_admin')
          or exists (select 1 from public.company_members where user_id = p_actor and company_id = v_owner and status = 'active')) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('client_pipeline'));
  select client_id into client from public.client_pipeline
   where company_id = v_company and rented_property_id = p_property_id and status = 'rented';
  if client is not null then
    select max(created_at) into rented_at from public.client_status_events
     where company_id = v_company and client_id = client and status = 'rented';
    select status into previous from public.client_status_events
     where company_id = v_company and client_id = client and status <> 'rented'
       and (rented_at is null or created_at < rented_at)
     order by created_at desc limit 1;
    previous := coalesce(previous, public.client_derived_status(v_company, client));
    update public.client_pipeline
       set status = previous, rented_property_id = null, updated_at = now(), updated_by = p_actor
     where company_id = v_company and client_id = client;
    insert into public.client_status_events (company_id, client_id, status, property_id, changed_by)
    values (v_company, client, previous, p_property_id, p_actor);
  end if;
  update public.properties set status = p_new_status where id = p_property_id;
  perform public.audit_write(p_actor, v_owner, 'rental.release', 'property', p_property_id::text,
    jsonb_build_object('client_id', client, 'status', previous, 'property_status', p_new_status));
  return jsonb_build_object('client_id', client, 'status', previous);
end $$;
create or replace function public.assign_client(p_actor uuid, p_client_id uuid, p_agent_id uuid, p_property_id uuid, p_company uuid default null)
returns void language plpgsql set search_path to 'public' as $$
declare v_company uuid;
begin
  if not public.has_module(p_actor, 'clients') or not public.has_module(p_actor, 'clients_assign') then raise exception 'Access denied'; end if;
  perform pg_advisory_xact_lock(hashtext('access_management'));
  if not exists (select 1 from public.user_roles where user_id = p_client_id and role = 'client') then raise exception 'The selected user must have the Client role.'; end if;
  v_company := public.client_action_company(p_actor, p_company, p_client_id, p_property_id);
  if p_agent_id is not null and not exists (select 1 from public.company_members where user_id = p_agent_id and company_id = v_company and status = 'active') then
    raise exception 'The selected user cannot be assigned as an agent.';
  end if;
  if p_property_id is not null and not exists (select 1 from public.properties where id = p_property_id and public.work_company(id) = v_company for key share) then
    raise exception 'The selected property does not exist.';
  end if;
  update public.company_clients
     set assigned_adviser_id = p_agent_id, property_of_interest_id = p_property_id,
         source = case when p_property_id is not null and source = 'manual' then 'interest' else source end
   where company_id = v_company and client_id = p_client_id;
  if not found then raise exception 'Client not found'; end if;
  update public.profiles set assigned_adviser_id = p_agent_id, property_of_interest_id = p_property_id where id = p_client_id;
end $$;
create or replace function public.set_client_property(p_actor uuid, p_client_id uuid, p_property_id uuid, p_company uuid default null)
returns void language plpgsql set search_path to 'public' as $$
declare v_company uuid;
begin
  if not public.has_module(p_actor, 'clients') then raise exception 'Access denied'; end if;
  if not exists (select 1 from public.user_roles where user_id = p_client_id and role = 'client') then
    raise exception 'The selected user must have the Client role.';
  end if;
  v_company := public.client_action_company(p_actor, p_company, p_client_id, p_property_id);
  if p_property_id is not null
     and not exists (select 1 from public.properties where id = p_property_id and public.work_company(id) = v_company for key share) then
    raise exception 'The selected property does not exist.';
  end if;
  update public.company_clients
     set property_of_interest_id = p_property_id,
         source = case when p_property_id is not null and source = 'manual' then 'interest' else source end
   where company_id = v_company and client_id = p_client_id;
  if not found then raise exception 'Client not found'; end if;
  update public.profiles set property_of_interest_id = p_property_id where id = p_client_id;
end $$;
create or replace function public.manage_showing_staff(p_actor uuid, p_action text, p_data jsonb)
returns uuid language plpgsql set search_path to 'public' as $$
declare v_all boolean; v_client uuid; v_id uuid; v_date date; v_time text; v_status text; v_assigned uuid; v_company uuid; v_super boolean;
begin
  if auth.role() is distinct from 'service_role' or not public.has_module(p_actor, 'showings') then raise exception 'Access denied' using errcode = '42501'; end if;
  v_all := public.has_module(p_actor, 'showings_all');
  v_super := exists (select 1 from public.user_roles where user_id = p_actor and role = 'super_admin');
  if p_action = 'create' then
    v_client := (p_data->>'userId')::uuid;
    select public.work_company(id) into v_company from public.properties where id = (p_data->>'propertyId')::uuid and status = 'active';
    if v_company is null then raise exception 'This property is not available for showings.'; end if;
  else
    v_id := (p_data->>'id')::uuid;
    select user_id, company_id into v_client, v_company from public.showings where id = v_id for update;
    if not found then raise exception 'Showing not found'; end if;
  end if;
  if not v_super and not exists (select 1 from public.company_members where user_id = p_actor and company_id = v_company and status = 'active') then
    raise exception 'Showing not found' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = v_client) then raise exception 'Client not found'; end if;
  select assigned_adviser_id into v_assigned from public.company_clients where company_id = v_company and client_id = v_client;
  if not v_all and v_assigned is distinct from p_actor then raise exception 'You can only manage showings for your assigned clients.' using errcode = '42501'; end if;
  if p_action = 'create' then
    if not exists (select 1 from public.user_roles where user_id = v_client and role = 'client') then raise exception 'Please select a user with the Client role.'; end if;
  end if;
  if p_action in ('create', 'reschedule') then
    v_date := (p_data->>'date')::date; v_time := p_data->>'time';
    if v_date is null or v_date < (now() at time zone 'America/New_York')::date then raise exception 'The showing date must be today or later.'; end if;
    if v_time is null or not (v_time = any (array['8:00 AM','9:00 AM','10:00 AM','11:00 AM','12:00 PM','1:00 PM','2:00 PM','3:00 PM','4:00 PM','5:00 PM','6:00 PM','7:00 PM','8:00 PM'])) then raise exception 'Please select a valid showing time.'; end if;
  end if;
  if p_action in ('create', 'status') then
    v_status := coalesce(p_data->>'status', 'pending');
    if not (v_status = any (array['pending','confirmed','completed','cancelled'])) then raise exception 'Please select a valid status.'; end if;
  end if;
  if p_action = 'create' then
    insert into public.showings (user_id, property_id, showing_date, showing_time, status)
    values (v_client, (p_data->>'propertyId')::uuid, v_date, v_time, v_status) returning id into v_id;
  elsif p_action = 'reschedule' then update public.showings set showing_date = v_date, showing_time = v_time where id = v_id;
  elsif p_action = 'status' then update public.showings set status = v_status where id = v_id;
  elsif p_action = 'delete' then
    if not v_all then raise exception 'Showings All access is required to delete showings.' using errcode = '42501'; end if;
    delete from public.showings where id = v_id;
  else raise exception 'Unknown showing action'; end if;
  if v_super then
    perform public.audit_write(p_actor, v_company, 'showing.' || p_action, 'showing', v_id::text, p_data);
  end if;
  return v_id;
end $$;
create or replace function public.showings_company() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  select public.work_company(id) into new.company_id from public.properties where id = new.property_id;
  if new.company_id is null then raise exception 'This property is not available for showings.'; end if;
  if tg_op = 'INSERT' or new.user_id is distinct from old.user_id or new.property_id is distinct from old.property_id then
    insert into public.company_clients (company_id, client_id, source)
    select new.company_id, new.user_id, 'showing'
     where exists (select 1 from public.user_roles where user_id = new.user_id and role = 'client')
    on conflict do nothing;
  end if;
  return new;
end $$;

-- Datos existentes: los showings de propiedades de socias pasan a la empresa operadora,
-- y sus clientes quedan vinculados a JCM.
alter table public.showings disable trigger user;
update public.showings s set company_id = public.work_company(s.property_id)
 where s.company_id is distinct from public.work_company(s.property_id)
   and public.work_company(s.property_id) is not null;
alter table public.showings enable trigger user;
insert into public.company_clients (company_id, client_id, source, property_of_interest_id)
select public.operator_company(), cc.client_id, cc.source, cc.property_of_interest_id
  from public.company_clients cc join public.companies c on c.id = cc.company_id
 where not c.is_operator and public.operator_company() is not null
on conflict do nothing;

-- ---------- 4. Aplicaciones por propiedad: JCM envía, el dueño decide ----------
create table if not exists public.property_applications (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  application_id uuid references public.applications(id) on delete set null,
  status text not null default 'sent' check (status in ('sent', 'approved', 'rejected', 'withdrawn')),
  jcm_note text check (length(jcm_note) <= 2000),
  owner_note text check (length(owner_note) <= 2000),
  sent_by uuid references public.profiles(id) on delete set null,
  sent_at timestamptz not null default now(),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  updated_at timestamptz not null default now()
);
create unique index if not exists property_applications_open
  on public.property_applications (client_id, property_id) where status in ('sent', 'approved');
create index if not exists property_applications_company_idx on public.property_applications (company_id, status, sent_at desc);
create index if not exists property_applications_client_idx on public.property_applications (client_id);
alter table public.property_applications enable row level security;
-- Solo el servidor (service_role) lee y escribe; el navegador no tiene acceso directo.
revoke all on public.property_applications from anon, authenticated;
grant all on public.property_applications to service_role;

-- JCM envía la aplicación de un cliente al dueño de una propiedad
create or replace function public.send_property_application(p_actor uuid, p_client uuid, p_property uuid, p_note text)
returns uuid language plpgsql security invoker set search_path to 'public' as $$
declare v_owner uuid; v_work uuid; v_app uuid; v_id uuid; v_super boolean; v_status text;
begin
  v_super := exists (select 1 from public.user_roles where user_id = p_actor and role = 'super_admin');
  select company_id, public.work_company(id) into v_owner, v_work from public.properties where id = p_property and status = 'active';
  if v_owner is null then raise exception 'This property is not available.'; end if;
  if not v_super and not (public.has_module(p_actor, 'applications')
       and exists (select 1 from public.company_members where user_id = p_actor and company_id = v_work and status = 'active')) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not exists (select 1 from public.company_clients where company_id = v_work and client_id = p_client) then
    raise exception 'Client not found';
  end if;
  select id into v_app from public.applications where user_id = p_client order by created_at desc limit 1;
  if v_app is null then raise exception 'This client has no application yet.'; end if;
  if length(coalesce(p_note, '')) > 2000 then raise exception 'The note is too long.'; end if;
  if exists (select 1 from public.property_applications where property_id = p_property and status = 'approved') then
    raise exception 'The owner already approved another applicant for this property.';
  end if;
  if exists (select 1 from public.property_applications where client_id = p_client and property_id = p_property and status in ('sent', 'approved')) then
    raise exception 'This application was already sent to the owner.';
  end if;
  insert into public.property_applications (client_id, property_id, company_id, application_id, jcm_note, sent_by)
  values (p_client, p_property, v_owner, v_app, nullif(trim(p_note), ''), p_actor)
  returning id into v_id;

  -- El cliente pasa a "application" en el proceso de JCM (si estaba antes de esa etapa)
  select status into v_status from public.client_pipeline where company_id = v_work and client_id = p_client;
  if coalesce(v_status, 'new') in ('new', 'qualified', 'showing') then
    insert into public.client_pipeline (company_id, client_id, status, updated_at, updated_by)
    values (v_work, p_client, 'application', now(), p_actor)
    on conflict (company_id, client_id) do update set status = 'application', rented_property_id = null, updated_at = now(), updated_by = p_actor;
    insert into public.client_status_events (company_id, client_id, status, property_id, changed_by)
    values (v_work, p_client, 'application', p_property, p_actor);
  end if;
  perform public.audit_write(p_actor, v_owner, 'application.sent', 'property_application', v_id::text,
    jsonb_build_object('client_id', p_client, 'property_id', p_property));
  return v_id;
end $$;

-- JCM retira una aplicación que aún no tiene decisión
create or replace function public.withdraw_property_application(p_actor uuid, p_id uuid)
returns void language plpgsql security invoker set search_path to 'public' as $$
declare r public.property_applications; v_work uuid;
begin
  select * into r from public.property_applications where id = p_id for update;
  if not found then raise exception 'Application not found'; end if;
  v_work := public.work_company(r.property_id);
  if not (exists (select 1 from public.user_roles where user_id = p_actor and role = 'super_admin')
          or (public.has_module(p_actor, 'applications')
              and exists (select 1 from public.company_members where user_id = p_actor and company_id = v_work and status = 'active'))) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if r.status <> 'sent' then raise exception 'Only applications waiting for the owner can be withdrawn.'; end if;
  update public.property_applications set status = 'withdrawn', updated_at = now() where id = p_id;
  perform public.audit_write(p_actor, r.company_id, 'application.withdrawn', 'property_application', p_id::text,
    jsonb_build_object('client_id', r.client_id, 'property_id', r.property_id));
end $$;

-- El dueño (o Super Admin) aprueba o rechaza
create or replace function public.decide_property_application(p_actor uuid, p_id uuid, p_decision text, p_note text)
returns void language plpgsql security invoker set search_path to 'public' as $$
declare r public.property_applications; v_work uuid; v_status text;
begin
  if p_decision not in ('approved', 'rejected') then raise exception 'Invalid decision'; end if;
  if length(coalesce(p_note, '')) > 2000 then raise exception 'The note is too long.'; end if;
  select * into r from public.property_applications where id = p_id for update;
  if not found then raise exception 'Application not found'; end if;
  if not (exists (select 1 from public.user_roles where user_id = p_actor and role = 'super_admin')
          or (public.has_module(p_actor, 'owner_reviews')
              and exists (select 1 from public.company_members where user_id = p_actor and company_id = r.company_id and status = 'active'))) then
    raise exception 'Application not found' using errcode = '42501';
  end if;
  if r.status <> 'sent' then raise exception 'This application was already decided or withdrawn.'; end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'Write the reason for the rejection.';
  end if;
  perform pg_advisory_xact_lock(hashtext('client_pipeline'));
  if p_decision = 'approved' and exists (select 1 from public.property_applications where property_id = r.property_id and status = 'approved') then
    raise exception 'Another applicant was already approved for this property.';
  end if;
  update public.property_applications
     set status = p_decision, owner_note = nullif(trim(p_note), ''), decided_by = p_actor, decided_at = now(), updated_at = now()
   where id = p_id;

  -- Se refleja en el proceso del cliente en JCM
  v_work := public.work_company(r.property_id);
  select status into v_status from public.client_pipeline where company_id = v_work and client_id = r.client_id;
  if coalesce(v_status, '') <> 'rented'
     and (p_decision = 'approved'
          or not exists (select 1 from public.property_applications
                          where client_id = r.client_id and id <> p_id and status in ('sent', 'approved'))) then
    insert into public.client_pipeline (company_id, client_id, status, updated_at, updated_by)
    values (v_work, r.client_id, p_decision, now(), p_actor)
    on conflict (company_id, client_id) do update set status = excluded.status, rented_property_id = null, updated_at = now(), updated_by = p_actor;
    insert into public.client_status_events (company_id, client_id, status, property_id, changed_by)
    values (v_work, r.client_id, p_decision, r.property_id, p_actor);
  end if;
  perform public.audit_write(p_actor, r.company_id, 'application.' || p_decision, 'property_application', p_id::text,
    jsonb_build_object('client_id', r.client_id, 'property_id', r.property_id, 'note', nullif(trim(p_note), '')));
end $$;

-- ---------- 5. Crear empresa con su dueño en un solo paso ----------
create or replace function public.save_company_with_owner(p_actor uuid, p_id uuid, p_data jsonb, p_owner uuid)
returns uuid language plpgsql security invoker set search_path to 'public' as $$
declare v_id uuid; v_current uuid;
begin
  if p_id is null and p_owner is null then raise exception 'Select the company owner.'; end if;
  if trim(coalesce(p_data->>'email', '')) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email.'; end if;
  if coalesce(p_data->>'phone', '') !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'Enter a valid phone number.'; end if;
  if length(trim(coalesce(p_data->>'address', ''))) < 3 or length(trim(coalesce(p_data->>'city', ''))) < 2
     or length(trim(coalesce(p_data->>'state', ''))) < 2 or length(trim(coalesce(p_data->>'zip_code', ''))) < 3 then
    raise exception 'Complete the company address.';
  end if;
  v_id := public.save_company(p_actor, p_id, p_data);
  select user_id into v_current from public.company_members where company_id = v_id and is_owner;
  if p_owner is not null and p_owner is distinct from v_current then
    perform public.set_company_owner(p_actor, v_id, p_owner);
  end if;
  return v_id;
end $$;

revoke all on function public.send_property_application(uuid, uuid, uuid, text), public.withdraw_property_application(uuid, uuid),
  public.decide_property_application(uuid, uuid, text, text), public.save_company_with_owner(uuid, uuid, jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.send_property_application(uuid, uuid, uuid, text), public.withdraw_property_application(uuid, uuid),
  public.decide_property_application(uuid, uuid, text, text), public.save_company_with_owner(uuid, uuid, jsonb, uuid)
  to service_role;

notify pgrst, 'reload schema';
select 'paso 19 listo' as resultado;
