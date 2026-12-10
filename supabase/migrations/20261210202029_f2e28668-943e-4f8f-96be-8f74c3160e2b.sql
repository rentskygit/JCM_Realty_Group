-- =====================================================================
-- FASE 1 — Companies and data isolation
-- =====================================================================

-- ---------- 1. New tables ----------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 200),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  type text not null default 'owner' check (type in ('owner','property_manager','brokerage')),
  logo_path text, email text, phone text, website text,
  address text, city text, state text, zip_code text,
  status text not null default 'pending' check (status in ('pending','active','suspended')),
  receives_new_clients boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.company_roles (
  company_id uuid not null references public.companies(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9_]+$' and slug not in ('super_admin','client','staff')),
  name text not null,
  description text,
  is_active boolean not null default true,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (company_id, slug)
);

create table public.company_role_modules (
  company_id uuid not null,
  role text not null,
  module_key text not null references public.modules(key) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (company_id, role, module_key),
  foreign key (company_id, role) references public.company_roles(company_id, slug) on delete cascade on update cascade
);

create table public.company_members (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  role text not null,
  is_owner boolean not null default false,
  status text not null default 'active' check (status in ('active','invited','disabled')),
  created_at timestamptz not null default now(),
  primary key (company_id, user_id),
  foreign key (company_id, role) references public.company_roles(company_id, slug) on update cascade
);

create table public.company_clients (
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  source text not null default 'manual' check (source in ('showing','interest','application','chat','manual')),
  assigned_adviser_id uuid references public.profiles(id) on delete set null,
  property_of_interest_id uuid references public.properties(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (company_id, client_id)
);
create index company_clients_client_idx on public.company_clients (client_id);
create index company_clients_adviser_idx on public.company_clients (company_id, assigned_adviser_id);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  company_id uuid references public.companies(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);
create index audit_log_company_idx on public.audit_log (company_id, created_at desc);
create index audit_log_actor_idx on public.audit_log (actor_id, created_at desc);

grant select, insert, update, delete on public.companies, public.company_roles, public.company_role_modules, public.company_members, public.company_clients to authenticated;
grant select on public.audit_log to authenticated;
grant all on public.companies, public.company_roles, public.company_role_modules, public.company_members, public.company_clients, public.audit_log to service_role;

alter table public.companies enable row level security;
alter table public.company_roles enable row level security;
alter table public.company_role_modules enable row level security;
alter table public.company_members enable row level security;
alter table public.company_clients enable row level security;
alter table public.audit_log enable row level security;

-- ---------- 2. Catalog additions ----------
alter table public.modules add column platform_only boolean not null default false;
insert into public.modules (key, name, description, path, sort_order, show_in_menu, is_active, platform_only)
values ('audit_log', 'Audit log', 'Platform record of sensitive actions (Super Admin only)', '/admin/audit-log', 95, true, true, true)
on conflict (key) do nothing;
insert into public.roles (slug, name, description, is_system, is_active)
values ('staff', 'Company staff', 'Member of a company with a role defined by that company', true, true)
on conflict (slug) do nothing;

-- ---------- 3. company_id columns (nullable until backfilled) ----------
alter table public.properties add column company_id uuid references public.companies(id);
alter table public.property_categories add column company_id uuid references public.companies(id);
alter table public.showings add column company_id uuid references public.companies(id);
alter table public.client_notes add column company_id uuid references public.companies(id);
alter table public.client_status_events add column company_id uuid references public.companies(id);
alter table public.client_pipeline add column company_id uuid references public.companies(id);
alter table public.qualifications add column company_id uuid references public.companies(id);

-- ---------- 4. JCM Realty Group + migration of existing data ----------
do $$
declare jcm uuid;
begin
  insert into public.companies (name, slug, type, status, website, receives_new_clients)
  values ('JCM Realty Group', 'jcm-realty-group', 'brokerage', 'active', 'https://jcmrealtygroup.com', true)
  returning id into jcm;

  insert into public.company_roles (company_id, slug, name, description, is_active, is_system)
  select jcm, slug, name, description, is_active, is_system
    from public.roles where slug not in ('super_admin', 'client', 'staff');

  insert into public.company_role_modules (company_id, role, module_key)
  select jcm, rm.role, rm.module_key
    from public.role_modules rm where rm.role not in ('super_admin', 'client', 'staff');

  insert into public.company_members (company_id, user_id, role)
  select distinct on (ur.user_id) jcm, ur.user_id, ur.role
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
   where ur.role not in ('super_admin', 'client', 'staff')
     and not exists (select 1 from public.user_roles s where s.user_id = ur.user_id and s.role = 'super_admin')
   order by ur.user_id, (ur.role = 'admin') desc, ur.role;

  update public.company_members m set is_owner = true
   where m.company_id = jcm and m.user_id = (
     select cm.user_id from public.company_members cm join public.profiles p on p.id = cm.user_id
      where cm.company_id = jcm and cm.role = 'admin' order by p.created_at nulls last, cm.user_id limit 1);

  update public.properties set company_id = jcm;
  update public.property_categories set company_id = jcm;
  update public.client_notes set company_id = jcm;
  update public.client_status_events set company_id = jcm;
  update public.client_pipeline set company_id = jcm;
  update public.qualifications set company_id = jcm where user_id is null;
  alter table public.showings disable trigger user;
  update public.showings set company_id = jcm;
  alter table public.showings enable trigger user;

  insert into public.company_clients (company_id, client_id, source, assigned_adviser_id, property_of_interest_id)
  select jcm, p.id, 'manual',
         case when exists (select 1 from public.company_members m where m.user_id = p.assigned_adviser_id) then p.assigned_adviser_id end,
         p.property_of_interest_id
    from public.profiles p
   where exists (select 1 from public.user_roles ur where ur.user_id = p.id and ur.role = 'client')
  on conflict do nothing;
end $$;

alter table public.properties alter column company_id set not null;
alter table public.property_categories alter column company_id set not null;
alter table public.showings alter column company_id set not null;
alter table public.client_notes alter column company_id set not null;
alter table public.client_status_events alter column company_id set not null;
alter table public.client_pipeline alter column company_id set not null;

create index properties_company_idx on public.properties (company_id, status);
create index property_categories_company_idx on public.property_categories (company_id);
create index showings_company_idx on public.showings (company_id, showing_date);
create index client_notes_company_idx on public.client_notes (company_id, client_id);
create index client_status_events_company_idx on public.client_status_events (company_id, client_id, created_at desc);
create index qualifications_company_idx on public.qualifications (company_id);

alter table public.client_pipeline drop constraint client_pipeline_pkey;
alter table public.client_pipeline add primary key (company_id, client_id);
create index client_pipeline_client_idx on public.client_pipeline (client_id);

alter table public.property_categories drop constraint property_categories_slug_key;
alter table public.property_categories add constraint property_categories_company_slug_key unique (company_id, slug);

-- ---------- 5. Helper functions ----------
create or replace function public.is_platform_admin(_uid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select (_uid = auth.uid() or auth.role() = 'service_role')
     and exists (select 1 from public.user_roles where user_id = _uid and role = 'super_admin');
$$;

create or replace function public.my_company_id() returns uuid
language sql stable security definer set search_path to 'public' as $$
  select company_id from public.company_members where user_id = auth.uid() and status = 'active';
$$;

create or replace function public.is_company_member(_company uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.company_members
                  where user_id = auth.uid() and company_id = _company and status = 'active');
$$;

create or replace function public.is_company_colleague(_user uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.company_members m
                  where m.user_id = _user and m.company_id = public.my_company_id());
$$;

create or replace function public.can_see_client(_client uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.is_platform_admin(auth.uid())
      or exists (select 1 from public.company_clients cc
                  where cc.client_id = _client and cc.company_id = public.my_company_id());
$$;

create or replace function public.default_company() returns uuid
language sql stable security definer set search_path to 'public' as $$
  select (array_agg(id))[1] from public.companies having count(*) = 1;
$$;

-- Company the actor works in. Super Admin: the requested one (null = all companies).
-- Everyone else: always their own membership; the requested value is ignored.
create or replace function public.resolve_actor_company(p_actor uuid, p_requested uuid) returns uuid
language plpgsql stable security definer set search_path to 'public' as $$
declare v uuid;
begin
  if auth.role() is distinct from 'service_role' and p_actor is distinct from auth.uid() then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if exists (select 1 from public.user_roles where user_id = p_actor and role = 'super_admin') then
    if p_requested is not null and not exists (select 1 from public.companies where id = p_requested) then
      raise exception 'Company not found';
    end if;
    return p_requested;
  end if;
  select company_id into v from public.company_members where user_id = p_actor and status = 'active';
  if v is null then raise exception 'Access denied' using errcode = '42501'; end if;
  return v;
end $$;

create or replace function public.audit_write(p_actor uuid, p_company uuid, p_action text, p_entity text, p_entity_id text, p_details jsonb)
returns void language sql set search_path to 'public' as $$
  insert into public.audit_log (actor_id, company_id, action, entity, entity_id, details)
  values (p_actor, p_company, p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb));
$$;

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
         and (cm.role = 'admin' or cm.is_owner
              or coalesce(
                   (select o.granted from public.user_module_overrides o where o.user_id = _uid and o.module_key = _module),
                   exists (select 1 from public.company_roles r
                             join public.company_role_modules rm on rm.company_id = r.company_id and rm.role = r.slug
                            where r.company_id = cm.company_id and r.slug = cm.role and r.is_active and rm.module_key = _module)
                   or (_module = 'showings_all' and exists (select 1 from public.profiles p where p.id = _uid and p.can_view_all_showings is true))))
    ));
$$;

create or replace function public.has_company_module(_company uuid, _module text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.is_platform_admin(auth.uid())
      or (_company is not null and public.my_company_id() = _company and public.has_module(auth.uid(), _module));
$$;

create or replace function public.is_admin(_uid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select (_uid = auth.uid() or auth.role() = 'service_role') and (
    exists (select 1 from public.user_roles where user_id = _uid and role = 'super_admin')
    or exists (select 1 from public.company_members cm join public.companies c on c.id = cm.company_id
                where cm.user_id = _uid and cm.status = 'active' and c.status <> 'suspended'
                  and (cm.role = 'admin' or cm.is_owner)));
$$;

create or replace function public.is_staff(_uid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select (_uid = auth.uid() or auth.role() = 'service_role') and (
    exists (select 1 from public.user_roles where user_id = _uid and role = 'super_admin')
    or exists (select 1 from public.company_members cm where cm.user_id = _uid and cm.status = 'active'));
$$;

create or replace function public.can_manage_property_media(_name text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.is_platform_admin(auth.uid()) or (
    public.has_module(auth.uid(), 'properties') and (
      split_part(_name, '/', 1) = public.my_company_id()::text
      or exists (select 1 from public.properties p
                  where p.id::text = split_part(_name, '/', 1) and p.company_id = public.my_company_id())
      or exists (select 1 from public.property_images i join public.properties p on p.id = i.property_id
                  where p.company_id = public.my_company_id() and i.image_path = _name)));
$$;

-- ---------- 6. company_id maintenance triggers ----------
create or replace function public.fill_company_id() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.company_id is null and tg_table_name = 'client_notes' then
    select company_id into new.company_id from public.company_members
     where user_id = (to_jsonb(new)->>'author_id')::uuid;
  end if;
  if new.company_id is null then new.company_id := public.default_company(); end if;
  return new;
end $$;
create trigger a_fill_company before insert on public.properties for each row execute function public.fill_company_id();
create trigger a_fill_company before insert on public.property_categories for each row execute function public.fill_company_id();
create trigger a_fill_company before insert on public.client_notes for each row execute function public.fill_company_id();
create trigger a_fill_company before insert on public.client_status_events for each row execute function public.fill_company_id();
create trigger a_fill_company before insert on public.client_pipeline for each row execute function public.fill_company_id();

create or replace function public.keep_company_id() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if new.company_id is distinct from old.company_id
     and not (auth.role() = 'service_role' or auth.uid() is null or public.is_platform_admin(auth.uid())) then
    raise exception 'The company of a record cannot be changed' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger keep_company before update on public.properties for each row execute function public.keep_company_id();
create trigger keep_company before update on public.property_categories for each row execute function public.keep_company_id();

-- A showing always belongs to the company of its property, and links the client to that company.
create or replace function public.showings_company() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  select company_id into new.company_id from public.properties where id = new.property_id;
  if new.company_id is null then raise exception 'This property is not available for showings.'; end if;
  if tg_op = 'INSERT' or new.user_id is distinct from old.user_id or new.property_id is distinct from old.property_id then
    insert into public.company_clients (company_id, client_id, source)
    select new.company_id, new.user_id, 'showing'
     where exists (select 1 from public.user_roles where user_id = new.user_id and role = 'client')
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger a_showings_company before insert or update on public.showings for each row execute function public.showings_company();

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.profiles (id, name, email, phone, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', new.email), new.email, new.raw_user_meta_data->>'phone', 'client');
  insert into public.user_roles (user_id, role) values (new.id, 'client');
  insert into public.company_clients (company_id, client_id, source)
  select id, new.id, 'manual' from public.companies where receives_new_clients and status = 'active'
  on conflict do nothing;
  return new;
end $$;

-- ---------- 7. Client status per company ----------
drop function public.client_derived_status(uuid);
create function public.client_derived_status(p_company uuid, p_client uuid) returns text
language sql stable security definer set search_path to 'public' as $$
  select case
    when exists (select 1 from public.applications where user_id = p_client) then 'application'
    when exists (select 1 from public.showings where user_id = p_client and coalesce(status, '') <> 'cancelled'
                    and (p_company is null or company_id = p_company))
      or exists (select 1 from public.qualifications where user_id = p_client and data->>'schedule_now' = 'Yes')
      then 'showing'
    when exists (select 1 from public.qualifications where user_id = p_client) then 'qualified'
    else 'new'
  end
$$;

create or replace function public.bump_client_status(p_client uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare c record; derived text; current_status text;
begin
  if p_client is null
     or not exists (select 1 from public.user_roles where user_id = p_client and role = 'client') then
    return;
  end if;
  for c in select company_id from public.company_clients where client_id = p_client loop
    derived := public.client_derived_status(c.company_id, p_client);
    select status into current_status from public.client_pipeline
     where company_id = c.company_id and client_id = p_client;
    if current_status is null then
      insert into public.client_pipeline (company_id, client_id, status) values (c.company_id, p_client, derived)
      on conflict (company_id, client_id) do nothing;
      if derived <> 'new' then
        insert into public.client_status_events (company_id, client_id, status) values (c.company_id, p_client, derived);
      end if;
    elsif current_status not in ('approved', 'rejected', 'rented')
          and public.client_status_rank(derived) > public.client_status_rank(current_status) then
      update public.client_pipeline set status = derived, updated_at = now(), updated_by = null
       where company_id = c.company_id and client_id = p_client;
      insert into public.client_status_events (company_id, client_id, status) values (c.company_id, p_client, derived);
    end if;
  end loop;
end $$;

-- Company a client action applies to when Super Admin is in "All companies".
create or replace function public.client_action_company(p_actor uuid, p_company uuid, p_client uuid, p_property uuid) returns uuid
language plpgsql stable security definer set search_path to 'public' as $$
declare v uuid; n integer;
begin
  v := public.resolve_actor_company(p_actor, p_company);
  if v is null and p_property is not null then
    select company_id into v from public.properties where id = p_property;
  end if;
  if v is null then
    select count(*), (array_agg(company_id))[1] into n, v from public.company_clients where client_id = p_client;
    if n <> 1 then v := null; end if;
  end if;
  if v is null then raise exception 'Select a company first.'; end if;
  return v;
end $$;

drop function public.set_client_status(uuid, uuid, text, uuid);
create function public.set_client_status(p_actor uuid, p_client_id uuid, p_status text, p_property_id uuid, p_company uuid default null)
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
    if not exists (select 1 from public.properties where id = p_property_id and company_id = v_company for update) then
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
declare client uuid; rented_at timestamptz; previous text; v_company uuid;
begin
  if not public.has_module(p_actor, 'properties') then raise exception 'Access denied'; end if;
  if p_new_status not in ('active', 'inactive') then raise exception 'Invalid property status'; end if;
  select company_id into v_company from public.properties where id = p_property_id;
  if v_company is null then raise exception 'Property not found'; end if;
  if not (exists (select 1 from public.user_roles where user_id = p_actor and role = 'super_admin')
          or exists (select 1 from public.company_members where user_id = p_actor and company_id = v_company and status = 'active')) then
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
  perform public.audit_write(p_actor, v_company, 'rental.release', 'property', p_property_id::text,
    jsonb_build_object('client_id', client, 'status', previous, 'property_status', p_new_status));
  return jsonb_build_object('client_id', client, 'status', previous);
end $$;

drop function public.list_clients_page(uuid, text, text, text, text, integer);
create function public.list_clients_page(p_actor uuid, p_search text default '', p_status text default 'all', p_agent text default 'all', p_property text default 'all', p_page integer default 1, p_company uuid default null)
returns jsonb language plpgsql set search_path to 'public' as $$
declare result jsonb; v_company uuid;
begin
  if not public.has_module(p_actor, 'clients') then raise exception 'Access denied'; end if;
  v_company := public.resolve_actor_company(p_actor, p_company);
  if length(p_search) > 100 or p_page < 1 or p_page > 100000
     or p_status not in ('all', 'new', 'qualified', 'showing', 'application', 'approved', 'rejected', 'rented') then
    raise exception 'Invalid filters';
  end if;
  if p_agent not in ('all', 'unassigned') then perform p_agent::uuid; end if;
  if p_property not in ('all', 'unassigned') then perform p_property::uuid; end if;
  with clients as (
    select p.id, cc.company_id, co.name as company_name, p.name, p.email,
           coalesce(nullif(trim(p.phone), ''), nullif(trim(q.data->>'phone'), ''), nullif(trim(a.data->>'phone'), '')) as phone,
           cc.assigned_adviser_id, cc.property_of_interest_id, q.id as qualification_id, a.id as application_id,
           coalesce(cp.status, public.client_derived_status(cc.company_id, p.id)) as status,
           case when pr.id is null then null else jsonb_build_object('id', pr.id, 'address', pr.address, 'unit_type', pr.unit_type, 'city', pr.city) end as property,
           case when agent.id is null then null else jsonb_build_object('id', agent.id, 'name', agent.name) end as agent,
           case when rp.id is null or cp.status <> 'rented' then null
                else jsonb_build_object('id', rp.id, 'address', rp.address, 'unit_type', rp.unit_type, 'city', rp.city) end as rented_property
      from public.profiles p
      left join public.company_clients cc on cc.client_id = p.id and (v_company is null or cc.company_id = v_company)
      left join public.companies co on co.id = cc.company_id
      left join lateral (select qq.id, qq.data from public.qualifications qq where qq.user_id = p.id order by qq.updated_at desc nulls last limit 1) q on true
      left join lateral (select ap.id, ap.data from public.applications ap where ap.user_id = p.id order by ap.updated_at desc nulls last, ap.id limit 1) a on true
      left join public.client_pipeline cp on cp.client_id = p.id and cp.company_id = cc.company_id
      left join public.properties pr on pr.id = cc.property_of_interest_id
      left join public.properties rp on rp.id = cp.rented_property_id
      left join public.profiles agent on agent.id = cc.assigned_adviser_id
     where exists (select 1 from public.user_roles ur where ur.user_id = p.id and ur.role = 'client')
       and (v_company is null or cc.company_id is not null)
       and (p_search = '' or position(lower(p_search) in lower(coalesce(p.name, ''))) > 0 or position(lower(p_search) in lower(coalesce(p.email, ''))) > 0)
       and (p_agent = 'all' or (p_agent = 'unassigned' and cc.assigned_adviser_id is null) or cc.assigned_adviser_id::text = p_agent)
       and (p_property = 'all' or (p_property = 'unassigned' and cc.property_of_interest_id is null) or cc.property_of_interest_id::text = p_property)
  ), filtered as (select * from clients where p_status = 'all' or status = p_status),
     paged as (select * from filtered order by name nulls last, id, company_name nulls last limit 20 offset (p_page - 1) * 20)
  select jsonb_build_object('rows', coalesce((select jsonb_agg(to_jsonb(paged)) from paged), '[]'::jsonb),
                            'total', (select count(*) from filtered)) into result;
  return result;
end $$;

-- ---------- 8. Client assignment per company ----------
drop function public.assign_client(uuid, uuid, uuid, uuid);
create function public.assign_client(p_actor uuid, p_client_id uuid, p_agent_id uuid, p_property_id uuid, p_company uuid default null)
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
  if p_property_id is not null and not exists (select 1 from public.properties where id = p_property_id and company_id = v_company for key share) then
    raise exception 'The selected property does not exist.';
  end if;
  update public.company_clients
     set assigned_adviser_id = p_agent_id, property_of_interest_id = p_property_id,
         source = case when p_property_id is not null and source = 'manual' then 'interest' else source end
   where company_id = v_company and client_id = p_client_id;
  if not found then raise exception 'Client not found'; end if;
  update public.profiles set assigned_adviser_id = p_agent_id, property_of_interest_id = p_property_id where id = p_client_id;
end $$;

drop function public.set_client_adviser(uuid, uuid, uuid);
create function public.set_client_adviser(p_actor uuid, p_client_id uuid, p_agent_id uuid, p_company uuid default null)
returns void language plpgsql set search_path to 'public' as $$
declare v_company uuid;
begin
  if not public.has_module(p_actor, 'clients_assign') then raise exception 'Access denied' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('access_management'));
  if not exists (select 1 from public.user_roles where user_id = p_client_id and role = 'client') then
    raise exception 'The selected user must have the Client role.';
  end if;
  v_company := public.client_action_company(p_actor, p_company, p_client_id, null);
  if p_agent_id is not null and not exists (select 1 from public.company_members where user_id = p_agent_id and company_id = v_company and status = 'active') then
    raise exception 'The selected user cannot be assigned as an agent.';
  end if;
  update public.company_clients set assigned_adviser_id = p_agent_id where company_id = v_company and client_id = p_client_id;
  if not found then raise exception 'Client not found'; end if;
  update public.profiles set assigned_adviser_id = p_agent_id where id = p_client_id;
end $$;

drop function public.set_client_property(uuid, uuid, uuid);
create function public.set_client_property(p_actor uuid, p_client_id uuid, p_property_id uuid, p_company uuid default null)
returns void language plpgsql set search_path to 'public' as $$
declare v_company uuid;
begin
  if not public.has_module(p_actor, 'clients') then raise exception 'Access denied'; end if;
  if not exists (select 1 from public.user_roles where user_id = p_client_id and role = 'client') then
    raise exception 'The selected user must have the Client role.';
  end if;
  v_company := public.client_action_company(p_actor, p_company, p_client_id, p_property_id);
  if p_property_id is not null
     and not exists (select 1 from public.properties where id = p_property_id and company_id = v_company for key share) then
    raise exception 'The selected property does not exist.';
  end if;
  update public.company_clients
     set property_of_interest_id = p_property_id,
         source = case when p_property_id is not null and source = 'manual' then 'interest' else source end
   where company_id = v_company and client_id = p_client_id;
  if not found then raise exception 'Client not found'; end if;
  update public.profiles set property_of_interest_id = p_property_id where id = p_client_id;
end $$;

-- ---------- 9. Showings per company ----------
drop function public.list_showing_clients_page(uuid, text, text, integer, text, integer);
create function public.list_showing_clients_page(p_actor uuid, p_search text default '', p_adviser text default 'all', p_min integer default 1, p_sort text default 'latest', p_page integer default 1, p_company uuid default null)
returns jsonb language plpgsql set search_path to 'public' as $$
declare v_all boolean; v_result jsonb; v_company uuid;
begin
  if auth.role() is distinct from 'service_role' or not public.has_module(p_actor, 'showings') then raise exception 'Access denied' using errcode = '42501'; end if;
  v_company := public.resolve_actor_company(p_actor, p_company);
  v_all := public.has_module(p_actor, 'showings_all');
  with candidates as (
    select p.id, s.company_id, co.name as company_name, p.name, p.email, cc.assigned_adviser_id, a.name as adviser_name,
           count(s.id)::integer as total, max(s.created_at) as last_created,
           exists (select 1 from public.qualifications q where q.user_id = p.id) as has_qualification,
           exists (select 1 from public.applications app where app.user_id = p.id) as has_application
      from public.profiles p
      join public.showings s on s.user_id = p.id
      join public.companies co on co.id = s.company_id
      left join public.company_clients cc on cc.company_id = s.company_id and cc.client_id = p.id
      left join public.profiles a on a.id = cc.assigned_adviser_id
     where exists (select 1 from public.user_roles ur where ur.user_id = p.id and ur.role = 'client')
       and (v_company is null or s.company_id = v_company)
       and (v_all or cc.assigned_adviser_id = p_actor)
       and (p_search = '' or p.name ilike '%' || p_search || '%' or p.email ilike '%' || p_search || '%')
       and (not v_all or p_adviser = 'all' or (p_adviser = 'unassigned' and cc.assigned_adviser_id is null) or cc.assigned_adviser_id::text = p_adviser)
     group by p.id, s.company_id, co.name, cc.assigned_adviser_id, a.name
    having count(s.id) >= greatest(p_min, 1)
  ), paged as (
    select * from candidates
     order by case when p_sort = 'name_asc' then lower(name) end asc nulls last,
              case when p_sort = 'showings_desc' then total end desc, last_created desc nulls last, id, company_id
     limit 20 offset (greatest(p_page, 1) - 1) * 20
  ) select jsonb_build_object('rows', coalesce((select jsonb_agg(to_jsonb(paged)) from paged), '[]'::jsonb), 'total', (select count(*) from candidates)) into v_result;
  return v_result;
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
    select company_id into v_company from public.properties where id = (p_data->>'propertyId')::uuid and status = 'active';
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

create or replace function public.showings_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid      uuid := auth.uid();
  v_today    date := (now() at time zone 'America/New_York')::date;
  v_is_staff boolean := false;
  v_count    integer;
begin
  if v_uid is not null then
    v_is_staff := public.is_platform_admin(v_uid)
      or (public.has_module(v_uid, 'showings')
          and exists (select 1 from public.company_members where user_id = v_uid and company_id = new.company_id and status = 'active'));
  end if;

  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  new.status := coalesce(new.status, 'pending');

  if v_uid is not null and not v_is_staff then
    if new.user_id is distinct from v_uid then
      raise exception 'You can only manage your own showings.';
    end if;

    if tg_op = 'INSERT' then
      new.status := 'pending';
      if not exists (select 1 from public.qualifications q where q.user_id = v_uid) then
        raise exception 'You must complete your qualification before scheduling a showing.';
      end if;
      if not exists (select 1 from public.properties p where p.id = new.property_id and p.status = 'active') then
        raise exception 'This property is not available for showings.';
      end if;
    else
      if new.status      is distinct from old.status
         or new.property_id is distinct from old.property_id
         or new.user_id     is distinct from old.user_id
         or new.notes       is distinct from old.notes then
        raise exception 'You can only change the date and time of your showing.';
      end if;
      if old.status in ('completed', 'cancelled')
         and (new.showing_date is distinct from old.showing_date
              or new.showing_time is distinct from old.showing_time) then
        raise exception 'This showing can no longer be rescheduled.';
      end if;
    end if;
  end if;

  if tg_op = 'INSERT' or new.showing_date is distinct from old.showing_date then
    if new.showing_date < v_today then
      raise exception 'The showing date must be today or later.';
    end if;
  end if;

  if tg_op = 'INSERT'
     or new.showing_date is distinct from old.showing_date
     or new.user_id is distinct from old.user_id then
    perform pg_advisory_xact_lock(hashtext(new.user_id::text || new.showing_date::text));
    select count(*) into v_count
      from public.showings s
     where s.user_id = new.user_id
       and s.showing_date = new.showing_date
       and s.id <> new.id;
    if v_count >= 3 then
      raise exception 'This client already has 3 showings on that day.';
    end if;
  end if;

  return new;
end $$;

-- ---------- 10. Properties ----------
create or replace function public.save_property_form(p_id uuid, p_payload jsonb, p_amenities uuid[], p_utilities uuid[])
returns uuid language plpgsql set search_path to 'public' as $$
declare r public.properties; saved_id uuid; v_company uuid;
begin
  r := jsonb_populate_record(null::public.properties, p_payload);
  if p_id is null then
    v_company := coalesce(r.company_id, public.default_company());
    if v_company is null then raise exception 'Select the company that owns this property.'; end if;
  else
    select company_id into v_company from public.properties where id = p_id;
    if v_company is null then raise exception 'Property not found'; end if;
  end if;
  if r.category_id is not null and not exists (select 1 from public.property_categories where id = r.category_id and company_id = v_company) then
    raise exception 'The selected category does not belong to this company.';
  end if;
  if p_id is null then
    insert into public.properties(company_id,category_id,slug,address,city,state,zip_code,unit_type,bathrooms,square_feet,virtual_tour_url,rent,deposit,available_date,lease_term_id,parking_type_id,parking_spot,cooling_system_id,heating_system_id,laundry_id,pet_friendly,max_pets,allow_cats,allow_small_dogs,small_dog_max_weight,allow_large_dogs,income_to_rent_ratio,allow_eviction_older_than_5_years,description,restrictions,internal_restrictions,status)
    values(v_company,r.category_id,r.slug,r.address,r.city,r.state,r.zip_code,r.unit_type,r.bathrooms,r.square_feet,r.virtual_tour_url,r.rent,r.deposit,r.available_date,r.lease_term_id,r.parking_type_id,r.parking_spot,r.cooling_system_id,r.heating_system_id,r.laundry_id,r.pet_friendly,r.max_pets,r.allow_cats,r.allow_small_dogs,r.small_dog_max_weight,r.allow_large_dogs,r.income_to_rent_ratio,r.allow_eviction_older_than_5_years,r.description,r.restrictions,r.internal_restrictions,r.status) returning id into saved_id;
  else
    update public.properties set category_id=r.category_id,slug=r.slug,address=r.address,city=r.city,state=r.state,zip_code=r.zip_code,unit_type=r.unit_type,bathrooms=r.bathrooms,square_feet=r.square_feet,virtual_tour_url=r.virtual_tour_url,rent=r.rent,deposit=r.deposit,available_date=r.available_date,lease_term_id=r.lease_term_id,parking_type_id=r.parking_type_id,parking_spot=r.parking_spot,cooling_system_id=r.cooling_system_id,heating_system_id=r.heating_system_id,laundry_id=r.laundry_id,pet_friendly=r.pet_friendly,max_pets=r.max_pets,allow_cats=r.allow_cats,allow_small_dogs=r.allow_small_dogs,small_dog_max_weight=r.small_dog_max_weight,allow_large_dogs=r.allow_large_dogs,income_to_rent_ratio=r.income_to_rent_ratio,allow_eviction_older_than_5_years=r.allow_eviction_older_than_5_years,description=r.description,restrictions=r.restrictions,internal_restrictions=r.internal_restrictions,status=r.status,updated_at=now() where id=p_id returning id into saved_id;
    if saved_id is null then raise exception 'Property not found'; end if;
  end if;
  delete from public.property_amenities where property_id=saved_id;
  insert into public.property_amenities(property_id,option_id) select saved_id, value from (select distinct unnest(p_amenities) as value) x;
  delete from public.property_utilities where property_id=saved_id;
  insert into public.property_utilities(property_id,option_id) select saved_id, value from (select distinct unnest(p_utilities) as value) x;
  return saved_id;
end $$;

create index if not exists property_views_property_time_idx on public.property_views (property_id, viewed_at desc);

create or replace function public.track_property_view(p_property_id uuid, p_user_id uuid, p_ip text, p_user_agent text)
returns boolean language plpgsql security invoker set search_path = public as $$
declare v_ip text := left(nullif(trim(coalesce(p_ip, '')), ''), 64);
begin
  if p_user_id is not null and exists (select 1 from public.user_roles where user_id = p_user_id and role = 'super_admin') then
    return false;
  end if;
  if not exists (select 1 from public.properties where id = p_property_id and status = 'active') then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtext('view_' || p_property_id::text || coalesce(p_user_id::text, v_ip, '')));
  if exists (
    select 1 from public.property_views v
     where v.property_id = p_property_id
       and v.viewed_at >= now() - interval '30 minutes'
       and ((p_user_id is not null and v.user_id = p_user_id)
            or (p_user_id is null and v.user_id is null and v.ip_address is not distinct from v_ip))
  ) then
    return false;
  end if;
  insert into public.property_views (property_id, user_id, ip_address, user_agent, viewed_at)
  values (p_property_id, p_user_id, v_ip, left(coalesce(p_user_agent, ''), 255), now());
  update public.properties set views_count = coalesce(views_count, 0) + 1 where id = p_property_id;
  return true;
end $$;

create or replace function public.property_view_stats(p_property_id uuid)
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'total', coalesce((select views_count from public.properties where id = p_property_id), 0),
    'unique_users', (select count(distinct user_id) from public.property_views where property_id = p_property_id and user_id is not null),
    'unique_ips', (select count(distinct ip_address) from public.property_views where property_id = p_property_id and ip_address is not null),
    'last_viewed_at', (select max(viewed_at) from public.property_views where property_id = p_property_id),
    'by_user', coalesce((
      select jsonb_agg(row_to_json(t) order by t.total desc, t.last_viewed_at desc)
        from (
          select v.user_id, p.name, p.email, count(*) as total, max(v.viewed_at) as last_viewed_at
            from public.property_views v
            left join public.profiles p on p.id = v.user_id
           where v.property_id = p_property_id and v.user_id is not null
           group by v.user_id, p.name, p.email
           order by count(*) desc
           limit 50
        ) t
    ), '[]'::jsonb)
  );
$$;

-- ---------- 11. Staff-created qualifications and applications ----------
drop function public.save_staff_application(uuid, uuid, uuid, jsonb);
create function public.save_staff_application(p_actor uuid, p_id uuid, p_user_id uuid, p_data jsonb, p_company uuid default null)
returns uuid language plpgsql set search_path to 'public' as $$
declare v_id uuid; v_company uuid; v_owner uuid;
begin
  if not public.has_module(p_actor, 'applications') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  v_company := public.resolve_actor_company(p_actor, p_company);
  if jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 65536 then
    raise exception 'Invalid application data';
  end if;
  if p_id is null then
    if p_user_id is null then
      raise exception 'Please select a user for this application.';
    end if;
    perform pg_advisory_xact_lock(hashtext('application_' || p_user_id::text));
    if not exists (select 1 from public.user_roles where user_id = p_user_id and role = 'client') then
      raise exception 'The selected user must have the Client role.';
    end if;
    if v_company is not null and not exists (select 1 from public.company_clients where company_id = v_company and client_id = p_user_id) then
      raise exception 'The selected user is not one of your clients.';
    end if;
    if exists (select 1 from public.applications where user_id = p_user_id) then
      raise exception 'An application for this user already exists.';
    end if;
    insert into public.applications (user_id, data, last_edited_by)
    values (p_user_id, p_data, p_actor)
    returning id into v_id;
  else
    select user_id into v_owner from public.applications where id = p_id;
    if not found or (v_company is not null and not exists (
         select 1 from public.company_clients where company_id = v_company and client_id = v_owner)) then
      raise exception 'Application not found';
    end if;
    update public.applications set data = p_data, last_edited_by = p_actor where id = p_id returning id into v_id;
  end if;
  return v_id;
end $$;

drop function public.save_staff_qualification(uuid, uuid, uuid, jsonb, boolean);
create function public.save_staff_qualification(p_actor uuid, p_id uuid, p_user_id uuid, p_data jsonb, p_confirm_overwrite boolean default false, p_company uuid default null)
returns uuid language plpgsql set search_path to 'public' as $$
declare v_id uuid; v_other uuid; v_company uuid; v_row public.qualifications;
begin
  if not public.has_module(p_actor, 'qualifications') then raise exception 'Access denied'; end if;
  v_company := public.resolve_actor_company(p_actor, p_company);
  if jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 65536 then raise exception 'Invalid qualification data'; end if;
  perform pg_advisory_xact_lock(hashtext('qualification_assignment'));
  if p_id is not null then
    select * into v_row from public.qualifications where id = p_id for update;
    if not found or (v_company is not null and not (
         (v_row.user_id is not null and exists (select 1 from public.company_clients where company_id = v_company and client_id = v_row.user_id))
         or (v_row.user_id is null and v_row.company_id = v_company))) then
      raise exception 'Qualification not found';
    end if;
  end if;
  if p_user_id is not null then
    if not exists (select 1 from public.user_roles where user_id = p_user_id and role = 'client') then raise exception 'The selected user must have the Client role.'; end if;
    if v_company is not null and not exists (select 1 from public.company_clients where company_id = v_company and client_id = p_user_id) then
      raise exception 'The selected user is not one of your clients.';
    end if;
    select id into v_other from public.qualifications where user_id = p_user_id and (p_id is null or id <> p_id) for update;
    if v_other is not null then
      if p_id is null then raise exception 'This user already has a qualification. Edit the existing qualification.'; end if;
      if not p_confirm_overwrite then raise exception 'This user already has a qualification. Confirm overwrite before submitting.'; end if;
      delete from public.qualifications where id = v_other;
    end if;
  end if;
  if p_id is null then
    insert into public.qualifications (user_id, data, last_edited_by, company_id)
    values (p_user_id, p_data, p_actor, coalesce(v_company, public.default_company())) returning id into v_id;
  else
    update public.qualifications set user_id = p_user_id, data = p_data, last_edited_by = p_actor where id = p_id returning id into v_id;
  end if;
  return v_id;
end $$;

-- ---------- 12. Users, roles and permissions per company ----------
create or replace function public.manage_access(p_actor uuid, p_action text, p_data jsonb)
returns jsonb language plpgsql set search_path to 'public' as $$
declare
  target uuid; slug_value text; old_role text; new_role text; new_roles text[];
  selected_modules text[]; base_modules text[]; old_modules text[];
  actor_admin boolean; actor_super boolean; affected uuid[]; member uuid;
  role_row public.company_roles; v_company uuid; target_company uuid;
  target_super boolean; target_owner boolean; staff_role boolean; created boolean;
begin
  if auth.role() <> 'service_role' then raise exception 'Forbidden' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(918273645);
  actor_admin := public.is_admin(p_actor);
  actor_super := exists (select 1 from public.user_roles where user_id = p_actor and role = 'super_admin');
  v_company := public.resolve_actor_company(p_actor, nullif(p_data->>'company', '')::uuid);

  if p_action in ('save_role', 'delete_role') then
    if not public.has_module(p_actor, 'roles') then
      raise exception 'Roles access required' using errcode = '42501';
    end if;
    v_company := coalesce(v_company, public.default_company());
    if v_company is null then raise exception 'Select a company to manage its roles.'; end if;
    slug_value := p_data->>'slug';
    select * into role_row from public.company_roles where company_id = v_company and slug = slug_value;

    if p_action = 'delete_role' then
      if role_row.slug is null then raise exception 'Role not found'; end if;
      if role_row.is_system then raise exception 'System roles cannot be deleted'; end if;
      select coalesce(array_agg(user_id), '{}') into affected from public.company_members where company_id = v_company and role = slug_value;
      delete from public.company_members where company_id = v_company and role = slug_value;
      foreach member in array affected loop
        delete from public.user_roles where user_id = member and role <> 'super_admin';
        insert into public.user_roles (user_id, role) values (member, 'client') on conflict do nothing;
        delete from public.user_module_overrides where user_id = member;
      end loop;
      delete from public.company_roles where company_id = v_company and slug = slug_value;
      perform public.audit_write(p_actor, v_company, 'role.delete', 'role', slug_value, jsonb_build_object('members', cardinality(affected)));
      return jsonb_build_object('slug', slug_value);
    end if;

    if p_data->>'name' is null or length(trim(p_data->>'name')) not between 1 and 100
       or length(coalesce(p_data->>'description', '')) > 2000 then
      raise exception 'Invalid role details';
    end if;
    select coalesce(array_agg(distinct value), '{}') into selected_modules
      from jsonb_array_elements_text(coalesce(p_data->'modules', '[]'));
    if exists (select 1 from unnest(selected_modules) k
                where not exists (select 1 from public.modules where key = k and not platform_only)) then
      raise exception 'Unknown module';
    end if;
    if slug_value = 'admin' and not actor_admin then
      raise exception 'Only administrators can change the Admin role' using errcode = '42501';
    end if;
    if not actor_admin and exists (
      select 1 from unnest(selected_modules) k
       where k in ('users', 'roles', 'properties', 'categories')
         and not exists (select 1 from public.company_role_modules where company_id = v_company and role = slug_value and module_key = k)
    ) then
      raise exception 'Only administrators can grant Users, Roles, Properties or Categories access' using errcode = '42501';
    end if;

    if coalesce((p_data->>'create')::boolean, false) then
      if slug_value !~ '^[a-z0-9_]+$' or length(slug_value) > 100 or slug_value in ('super_admin', 'client', 'staff') then
        raise exception 'Invalid role slug';
      end if;
      if role_row.slug is not null then raise exception 'A role with this name already exists'; end if;
      insert into public.company_roles (company_id, slug, name, description, is_active)
      values (v_company, slug_value, trim(p_data->>'name'), p_data->>'description', (p_data->>'active')::boolean);
    else
      if role_row.slug is null then raise exception 'Role not found'; end if;
      update public.company_roles
         set name = trim(p_data->>'name'), description = p_data->>'description', updated_at = now(),
             is_active = case when slug_value = 'admin' then true else (p_data->>'active')::boolean end
       where company_id = v_company and slug = slug_value;
    end if;

    select coalesce(array_agg(module_key), '{}') into old_modules
      from public.company_role_modules where company_id = v_company and role = slug_value;
    delete from public.company_role_modules where company_id = v_company and role = slug_value;
    insert into public.company_role_modules (company_id, role, module_key)
    select v_company, slug_value, k from unnest(selected_modules) k;
    delete from public.user_module_overrides o
     using public.company_members cm
     where cm.user_id = o.user_id and cm.company_id = v_company and cm.role = slug_value
       and o.module_key in (
         select k from unnest(selected_modules) k where not k = any(old_modules)
         union
         select k from unnest(old_modules) k where not k = any(selected_modules));
    perform public.audit_write(p_actor, v_company, 'role.save', 'role', slug_value,
      jsonb_build_object('modules', to_jsonb(selected_modules), 'previous', to_jsonb(old_modules)));
    return jsonb_build_object('slug', slug_value);

  elsif p_action in ('save_user', 'delete_user', 'validate_user') then
    if not public.has_module(p_actor, 'users') then
      raise exception 'Users access required' using errcode = '42501';
    end if;
    if p_action = 'delete_user' then
      raise exception 'Users cannot be deleted' using errcode = '42501';
    end if;
    target := (p_data->>'id')::uuid;
    created := coalesce((p_data->>'created')::boolean, false);
    if not exists (select 1 from public.profiles where id = target) then raise exception 'User profile not found'; end if;
    target_super := exists (select 1 from public.user_roles where user_id = target and role = 'super_admin');
    select company_id, role, is_owner into target_company, old_role, target_owner from public.company_members where user_id = target;
    old_role := coalesce(old_role, case when target_super then 'super_admin' else 'client' end);
    target_owner := coalesce(target_owner, false);

    select coalesce(array_agg(distinct value order by value), '{}') into new_roles
      from jsonb_array_elements_text(coalesce(p_data->'roles', '[]'));
    if cardinality(new_roles) = 0 then new_roles := array['client']; end if;
    if cardinality(new_roles) > 1 then raise exception 'A user can only have one role'; end if;
    new_role := new_roles[1];
    if new_role = 'staff' then raise exception 'Select active roles'; end if;

    -- Super Admin is a platform role: it is only assigned or removed directly in the database.
    if (new_role = 'super_admin') is distinct from target_super then
      raise exception 'Super Admin can only be assigned or removed directly in the database' using errcode = '42501';
    end if;
    if target_super and not actor_super then
      raise exception 'Access denied' using errcode = '42501';
    end if;
    staff_role := new_role not in ('client', 'super_admin');

    if actor_super then
      v_company := coalesce(target_company, v_company, case when staff_role then public.default_company() end);
    elsif target_company is distinct from v_company
          and not (target_company is null and (created or exists (
                select 1 from public.company_clients where company_id = v_company and client_id = target))) then
      raise exception 'User not found' using errcode = '42501';
    end if;

    if staff_role then
      if v_company is null then raise exception 'Select a company before assigning a staff role.'; end if;
      if target_company is not null and target_company <> v_company then
        raise exception 'This user already belongs to another company.';
      end if;
      if not exists (select 1 from public.company_roles
                      where company_id = v_company and slug = new_role and (is_active or slug = old_role)) then
        raise exception 'Select active roles';
      end if;
    end if;
    if (old_role = 'admin') is distinct from (new_role = 'admin') and not actor_admin then
      raise exception 'Only administrators can assign or remove Admin' using errcode = '42501';
    end if;
    if target = p_actor and old_role = 'admin' and new_role <> 'admin' then
      raise exception 'You cannot remove your own administrator roles' using errcode = '42501';
    end if;
    if target_owner and new_role <> old_role and not actor_super then
      raise exception 'The role of the company owner cannot be changed' using errcode = '42501';
    end if;

    select coalesce(array_agg(m.key), '{}') into old_modules from public.modules m where public.has_module(target, m.key);
    select coalesce(array_agg(m.key), '{}') into base_modules
      from public.modules m
     where m.is_active and not m.platform_only and staff_role and (
       new_role = 'admin'
       or exists (select 1 from public.company_role_modules rm
                    join public.company_roles r on r.company_id = rm.company_id and r.slug = rm.role and r.is_active
                   where rm.company_id = v_company and rm.role = new_role and rm.module_key = m.key)
       or (m.key = 'showings_all' and exists (select 1 from public.profiles where id = target and can_view_all_showings is true)));
    select coalesce(array_agg(distinct value), '{}') into selected_modules
      from jsonb_array_elements_text(coalesce(p_data->'modules', '[]'));

    if not target_super then
      if exists (select 1 from unnest(selected_modules) k
                  where not exists (select 1 from public.modules where key = k and is_active and not platform_only)) then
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
    if staff_role then
      insert into public.company_members (company_id, user_id, role) values (v_company, target, new_role)
      on conflict (company_id, user_id) do update set role = excluded.role;
      delete from public.user_roles where user_id = target and role <> 'super_admin';
      insert into public.user_roles (user_id, role)
      values (target, case when exists (select 1 from public.roles where slug = new_role) then new_role else 'staff' end)
      on conflict do nothing;
      if created then delete from public.company_clients where client_id = target; end if;
      if new_role <> 'admin' then
        insert into public.user_module_overrides (user_id, module_key, granted)
        select target, m.key, m.key = any(selected_modules)
          from public.modules m
         where m.is_active and not m.platform_only
           and (m.key = any(base_modules)) is distinct from (m.key = any(selected_modules));
      end if;
    elsif new_role = 'client' then
      delete from public.company_members where user_id = target;
      delete from public.user_roles where user_id = target and role <> 'client';
      insert into public.user_roles (user_id, role) values (target, 'client') on conflict do nothing;
      if created and v_company is not null then
        delete from public.company_clients where client_id = target and company_id <> v_company;
        insert into public.company_clients (company_id, client_id, source) values (v_company, target, 'manual')
        on conflict do nothing;
      end if;
    end if;
    perform public.audit_write(p_actor, coalesce(v_company, target_company), 'user.save', 'user', target::text,
      jsonb_build_object('role', new_role, 'previous_role', old_role, 'modules', to_jsonb(selected_modules), 'created', created));
    return jsonb_build_object('id', target, 'overridesReset', false);
  else
    raise exception 'Unknown operation';
  end if;
end $$;

-- ---------- 13. Function privileges ----------
revoke all on function public.resolve_actor_company(uuid, uuid) from public, anon, authenticated;
revoke all on function public.client_action_company(uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.audit_write(uuid, uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.default_company() from public, anon, authenticated;
revoke all on function public.fill_company_id() from public, anon, authenticated;
revoke all on function public.keep_company_id() from public, anon, authenticated;
revoke all on function public.showings_company() from public, anon, authenticated;
revoke all on function public.client_derived_status(uuid, uuid) from public, anon, authenticated;
revoke all on function public.set_client_status(uuid, uuid, text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.list_clients_page(uuid, text, text, text, text, integer, uuid) from public, anon, authenticated;
revoke all on function public.assign_client(uuid, uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.set_client_adviser(uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.set_client_property(uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.list_showing_clients_page(uuid, text, text, integer, text, integer, uuid) from public, anon, authenticated;
revoke all on function public.save_staff_application(uuid, uuid, uuid, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.save_staff_qualification(uuid, uuid, uuid, jsonb, boolean, uuid) from public, anon, authenticated;
revoke all on function public.track_property_view(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.property_view_stats(uuid) from public, anon, authenticated;
grant execute on function public.resolve_actor_company(uuid, uuid), public.client_action_company(uuid, uuid, uuid, uuid),
  public.audit_write(uuid, uuid, text, text, text, jsonb), public.default_company(), public.client_derived_status(uuid, uuid),
  public.set_client_status(uuid, uuid, text, uuid, uuid), public.list_clients_page(uuid, text, text, text, text, integer, uuid),
  public.assign_client(uuid, uuid, uuid, uuid, uuid), public.set_client_adviser(uuid, uuid, uuid, uuid),
  public.set_client_property(uuid, uuid, uuid, uuid), public.list_showing_clients_page(uuid, text, text, integer, text, integer, uuid),
  public.save_staff_application(uuid, uuid, uuid, jsonb, uuid), public.save_staff_qualification(uuid, uuid, uuid, jsonb, boolean, uuid),
  public.track_property_view(uuid, uuid, text, text), public.property_view_stats(uuid) to service_role;

revoke all on function public.is_platform_admin(uuid), public.my_company_id(), public.is_company_member(uuid),
  public.is_company_colleague(uuid), public.can_see_client(uuid), public.has_company_module(uuid, text),
  public.can_manage_property_media(text) from public, anon;
grant execute on function public.is_platform_admin(uuid), public.my_company_id(), public.is_company_member(uuid),
  public.is_company_colleague(uuid), public.can_see_client(uuid), public.has_company_module(uuid, text),
  public.can_manage_property_media(text) to authenticated, service_role;

-- ---------- 14. Row level security ----------
-- New tables
create policy companies_select on public.companies for select to authenticated
  using (public.is_platform_admin(auth.uid()) or public.is_company_member(id));
create policy companies_platform_write on public.companies for all to authenticated
  using (public.is_platform_admin(auth.uid())) with check (public.is_platform_admin(auth.uid()));

create policy company_members_select on public.company_members for select to authenticated
  using (public.is_platform_admin(auth.uid()) or user_id = auth.uid() or company_id = public.my_company_id());
create policy company_members_platform_write on public.company_members for all to authenticated
  using (public.is_platform_admin(auth.uid())) with check (public.is_platform_admin(auth.uid()));

create policy company_roles_select on public.company_roles for select to authenticated
  using (public.is_platform_admin(auth.uid()) or company_id = public.my_company_id());
create policy company_roles_platform_write on public.company_roles for all to authenticated
  using (public.is_platform_admin(auth.uid())) with check (public.is_platform_admin(auth.uid()));

create policy company_role_modules_select on public.company_role_modules for select to authenticated
  using (public.is_platform_admin(auth.uid()) or company_id = public.my_company_id());
create policy company_role_modules_platform_write on public.company_role_modules for all to authenticated
  using (public.is_platform_admin(auth.uid())) with check (public.is_platform_admin(auth.uid()));

create policy company_clients_select on public.company_clients for select to authenticated
  using (public.is_platform_admin(auth.uid()) or client_id = auth.uid() or company_id = public.my_company_id());
create policy company_clients_platform_write on public.company_clients for all to authenticated
  using (public.is_platform_admin(auth.uid())) with check (public.is_platform_admin(auth.uid()));

create policy audit_log_platform_read on public.audit_log for select to authenticated
  using (public.is_platform_admin(auth.uid()));

-- Properties and their children
drop policy if exists properties_read_admin on public.properties;
drop policy if exists properties_write_admin on public.properties;
create policy properties_read_company on public.properties for select to authenticated
  using (public.is_platform_admin(auth.uid()) or company_id = public.my_company_id());
create policy properties_write_company on public.properties for all to authenticated
  using (public.has_company_module(company_id, 'properties'))
  with check (public.has_company_module(company_id, 'properties'));

drop policy if exists amenities_write_admin on public.property_amenities;
create policy amenities_write_company on public.property_amenities for all to authenticated
  using (exists (select 1 from public.properties p where p.id = property_id and public.has_company_module(p.company_id, 'properties')))
  with check (exists (select 1 from public.properties p where p.id = property_id and public.has_company_module(p.company_id, 'properties')));
drop policy if exists utilities_write_admin on public.property_utilities;
create policy utilities_write_company on public.property_utilities for all to authenticated
  using (exists (select 1 from public.properties p where p.id = property_id and public.has_company_module(p.company_id, 'properties')))
  with check (exists (select 1 from public.properties p where p.id = property_id and public.has_company_module(p.company_id, 'properties')));
drop policy if exists images_write_admin on public.property_images;
create policy images_write_company on public.property_images for all to authenticated
  using (exists (select 1 from public.properties p where p.id = property_id and public.has_company_module(p.company_id, 'properties')))
  with check (exists (select 1 from public.properties p where p.id = property_id and public.has_company_module(p.company_id, 'properties')));
drop policy if exists videos_write_admin on public.property_videos;
create policy videos_write_company on public.property_videos for all to authenticated
  using (exists (select 1 from public.properties p where p.id = property_id and public.has_company_module(p.company_id, 'properties')))
  with check (exists (select 1 from public.properties p where p.id = property_id and public.has_company_module(p.company_id, 'properties')));

drop policy if exists categories_write_admin on public.property_categories;
create policy categories_read_company on public.property_categories for select to authenticated
  using (public.is_platform_admin(auth.uid()) or company_id = public.my_company_id());
create policy categories_write_company on public.property_categories for all to authenticated
  using (public.has_company_module(company_id, 'categories'))
  with check (public.has_company_module(company_id, 'categories'));

drop policy if exists options_write_admin on public.property_options;
create policy options_write_platform on public.property_options for all to authenticated
  using (public.is_platform_admin(auth.uid())) with check (public.is_platform_admin(auth.uid()));

drop policy if exists views_read_admin on public.property_views;
create policy views_read_company on public.property_views for select to authenticated
  using (exists (select 1 from public.properties p where p.id = property_id and public.has_company_module(p.company_id, 'properties')));

-- Profiles
drop policy if exists profiles_all_admin on public.profiles;
create policy profiles_platform_all on public.profiles for all to authenticated
  using (public.is_platform_admin(auth.uid())) with check (public.is_platform_admin(auth.uid()));
create policy profiles_select_company on public.profiles for select to authenticated
  using (public.is_company_colleague(id) or (public.my_company_id() is not null and public.can_see_client(id)));

-- Applications, qualifications, documents
drop policy if exists apps_module_all on public.applications;
drop policy if exists apps_staff_all on public.applications;
create policy apps_module_company on public.applications for all to authenticated
  using (public.has_module(auth.uid(), 'applications') and public.can_see_client(user_id))
  with check (public.has_module(auth.uid(), 'applications') and public.can_see_client(user_id));

drop policy if exists qual_module_all on public.qualifications;
drop policy if exists qual_staff_all on public.qualifications;
drop policy if exists qual_walkin_insert on public.qualifications;
create policy qual_module_company on public.qualifications for all to authenticated
  using (public.has_module(auth.uid(), 'qualifications') and (
           public.is_platform_admin(auth.uid())
           or (user_id is not null and public.can_see_client(user_id))
           or (user_id is null and company_id is not null and company_id = public.my_company_id())))
  with check (public.has_module(auth.uid(), 'qualifications') and (
           public.is_platform_admin(auth.uid())
           or (user_id is not null and public.can_see_client(user_id))
           or (user_id is null and company_id is not null and company_id = public.my_company_id())));

drop policy if exists documents_select_own_or_all on public.application_documents;
create policy documents_select_own_or_company on public.application_documents for select to authenticated
  using (user_id = auth.uid() or (public.has_module(auth.uid(), 'documents_all') and public.can_see_client(user_id)));

-- Showings
drop policy if exists showings_admin_all on public.showings;
create policy showings_company_all on public.showings for all to authenticated
  using (public.has_company_module(company_id, 'showings'))
  with check (public.has_company_module(company_id, 'showings'));

-- Client pipeline, history and notes (writes stay on the server)
grant select on public.client_pipeline, public.client_status_events, public.client_notes to authenticated;
create policy client_pipeline_read on public.client_pipeline for select to authenticated
  using (public.has_company_module(company_id, 'clients'));
create policy client_status_events_read on public.client_status_events for select to authenticated
  using (public.has_company_module(company_id, 'clients'));
create policy client_notes_read on public.client_notes for select to authenticated
  using (public.has_company_module(company_id, 'clients'));

-- Role catalog (platform templates) and permissions
drop policy if exists roles_write_admin on public.roles;
create policy roles_write_platform on public.roles for all to authenticated
  using (public.is_platform_admin(auth.uid())) with check (public.is_platform_admin(auth.uid()));
drop policy if exists role_modules_write_admin on public.role_modules;
create policy role_modules_write_platform on public.role_modules for all to authenticated
  using (public.is_platform_admin(auth.uid())) with check (public.is_platform_admin(auth.uid()));
drop policy if exists modules_write_admin on public.modules;
create policy modules_write_platform on public.modules for all to authenticated
  using (public.is_platform_admin(auth.uid())) with check (public.is_platform_admin(auth.uid()));
drop policy if exists overrides_read_own_or_admin on public.user_module_overrides;
drop policy if exists overrides_write_admin on public.user_module_overrides;
create policy overrides_read_own_or_company on public.user_module_overrides for select to authenticated
  using (auth.uid() = user_id or public.is_platform_admin(auth.uid())
         or (public.has_module(auth.uid(), 'users') and public.is_company_colleague(user_id)));
create policy overrides_write_platform on public.user_module_overrides for all to authenticated
  using (public.is_platform_admin(auth.uid())) with check (public.is_platform_admin(auth.uid()));
create policy user_roles_read_platform on public.user_roles for select to authenticated
  using (public.is_platform_admin(auth.uid()));

-- Property photos: only the staff of the company that owns the property
drop policy if exists "Admin delete property media" on storage.objects;
drop policy if exists "Admin insert property media" on storage.objects;
drop policy if exists "Admin read property media" on storage.objects;
drop policy if exists "Admin update property media" on storage.objects;
create policy "Company read property media" on storage.objects for select to authenticated
  using (bucket_id = 'property-media' and public.can_manage_property_media(name));
create policy "Company insert property media" on storage.objects for insert to authenticated
  with check (bucket_id = 'property-media' and public.can_manage_property_media(name));
create policy "Company update property media" on storage.objects for update to authenticated
  using (bucket_id = 'property-media' and public.can_manage_property_media(name))
  with check (bucket_id = 'property-media' and public.can_manage_property_media(name));
create policy "Company delete property media" on storage.objects for delete to authenticated
  using (bucket_id = 'property-media' and public.can_manage_property_media(name));
