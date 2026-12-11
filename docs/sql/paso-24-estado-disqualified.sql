-- =====================================================================
-- PASO 24 — Estado de cliente "disqualified" (no califica)
-- Ejecutar UNA vez en Supabase → SQL Editor → Run (después del paso 23). Es idempotente.
--
-- * "rejected"     = se rechazó su aplicación.
-- * "disqualified" = la persona no califica (ingresos, crédito, requisitos).
--   Es un estado final, como rejected: no avanza solo con nuevas acciones del cliente.
-- =====================================================================

-- Permitir el estado nuevo en el proceso del cliente
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.client_pipeline'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.client_pipeline drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.client_pipeline
  add constraint client_pipeline_status_check
  check (status in ('new', 'qualified', 'showing', 'application', 'approved', 'rejected', 'disqualified', 'rented'));

create or replace function public.client_status_rank(p_status text)
returns int language sql immutable as $$
  select case p_status when 'new' then 0 when 'qualified' then 1 when 'disqualified' then 1
                       when 'showing' then 2 when 'application' then 3 when 'approved' then 4
                       when 'rejected' then 4 when 'rented' then 5 else 0 end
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
    elsif current_status not in ('approved', 'rejected', 'disqualified', 'rented')
          and public.client_status_rank(derived) > public.client_status_rank(current_status) then
      update public.client_pipeline set status = derived, updated_at = now(), updated_by = null
       where company_id = c.company_id and client_id = p_client;
      insert into public.client_status_events (company_id, client_id, status) values (c.company_id, p_client, derived);
    end if;
  end loop;
end $$;

create or replace function public.set_client_status(p_actor uuid, p_client_id uuid, p_status text, p_property_id uuid, p_company uuid default null)
returns jsonb language plpgsql set search_path to 'public' as $$
declare old_row public.client_pipeline; other uuid; v_company uuid;
begin
  if not public.has_module(p_actor, 'clients') then raise exception 'Access denied'; end if;
  if p_status not in ('new', 'qualified', 'showing', 'application', 'approved', 'rejected', 'disqualified', 'rented') then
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
  if p_status in ('approved', 'rejected', 'disqualified', 'rented')
     or exists (select 1 from public.user_roles where user_id = p_actor and role = 'super_admin') then
    perform public.audit_write(p_actor, v_company, 'client.status', 'client', p_client_id::text,
      jsonb_build_object('status', p_status, 'previous', old_row.status, 'property_id', p_property_id));
  end if;
  return jsonb_build_object('status', p_status);
end $$;

create or replace function public.list_clients_page(p_actor uuid, p_search text default '', p_status text default 'all', p_agent text default 'all', p_property text default 'all', p_page integer default 1, p_company uuid default null)
returns jsonb language plpgsql set search_path to 'public' as $$
declare result jsonb; v_company uuid;
begin
  if not public.has_module(p_actor, 'clients') then raise exception 'Access denied'; end if;
  v_company := public.resolve_actor_company(p_actor, p_company);
  if length(p_search) > 100 or p_page < 1 or p_page > 100000
     or p_status not in ('all', 'new', 'qualified', 'showing', 'application', 'approved', 'rejected', 'disqualified', 'rented') then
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

notify pgrst, 'reload schema';
select 'paso 24 listo' as resultado;
