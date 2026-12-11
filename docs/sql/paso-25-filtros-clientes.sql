-- =====================================================================
-- PASO 25 — Filtros avanzados y columnas en la lista de clientes
-- Ejecutar UNA vez en Supabase → SQL Editor → Run (después del paso 24). Es idempotente.
--
-- list_clients_page_v2: igual que list_clients_page, con filtros por todos los datos
-- del cliente (nombre, email, teléfono, estado, agente, propiedad, fecha de registro,
-- calificación, aplicación, showings, etapa en Airtable y cuenta) y columnas nuevas.
-- =====================================================================

create or replace function public.list_clients_page_v2(p_actor uuid, p_filters jsonb, p_page integer default 1, p_company uuid default null)
returns jsonb language plpgsql set search_path to 'public' as $$
declare
  result jsonb;
  v_company uuid;
  f_search text := lower(trim(coalesce(p_filters->>'search', '')));
  f_name text := lower(trim(coalesce(p_filters->>'name', '')));
  f_email text := lower(trim(coalesce(p_filters->>'email', '')));
  f_phone text := regexp_replace(coalesce(p_filters->>'phone', ''), '\D', '', 'g');
  f_status text := coalesce(nullif(p_filters->>'status', ''), 'all');
  f_agent text := coalesce(nullif(p_filters->>'agent', ''), 'all');
  f_property text := coalesce(nullif(p_filters->>'property', ''), 'all');
  f_from date;
  f_to date;
  f_qualification text := coalesce(nullif(p_filters->>'qualification', ''), 'all');
  f_application text := coalesce(nullif(p_filters->>'application', ''), 'all');
  f_showing text := coalesce(nullif(p_filters->>'showing', ''), 'all');
  f_stage text := coalesce(nullif(p_filters->>'stage', ''), 'all');
  f_account text := coalesce(nullif(p_filters->>'account', ''), 'all');
begin
  if not public.has_module(p_actor, 'clients') then raise exception 'Access denied'; end if;
  v_company := public.resolve_actor_company(p_actor, p_company);
  if length(f_search) > 100 or length(f_name) > 100 or length(f_email) > 254 or length(f_phone) > 20
     or p_page < 1 or p_page > 100000
     or f_status not in ('all', 'new', 'qualified', 'showing', 'application', 'approved', 'rejected', 'disqualified', 'rented')
     or f_qualification not in ('all', 'yes', 'no') or f_application not in ('all', 'yes', 'no')
     or f_showing not in ('all', 'yes', 'no') or f_account not in ('all', 'pending', 'activated', 'web')
     or length(f_stage) > 60 then
    raise exception 'Invalid filters';
  end if;
  begin
    f_from := nullif(p_filters->>'from', '')::date;
    f_to := nullif(p_filters->>'to', '')::date;
  exception when others then raise exception 'Invalid filters';
  end;
  if f_agent not in ('all', 'unassigned') then perform f_agent::uuid; end if;
  if f_property not in ('all', 'unassigned') then perform f_property::uuid; end if;

  with clients as (
    select p.id, cc.company_id, co.name as company_name, p.name, p.email,
           coalesce(nullif(trim(p.phone), ''), nullif(trim(q.data->>'phone'), ''), nullif(trim(a.data->>'phone'), '')) as phone,
           cc.assigned_adviser_id, cc.property_of_interest_id, q.id as qualification_id, a.id as application_id,
           coalesce(cp.status, public.client_derived_status(cc.company_id, p.id)) as status,
           case when pr.id is null then null else jsonb_build_object('id', pr.id, 'address', pr.address, 'unit_type', pr.unit_type, 'city', pr.city) end as property,
           case when agent.id is null then null else jsonb_build_object('id', agent.id, 'name', agent.name) end as agent,
           case when rp.id is null or cp.status <> 'rented' then null
                else jsonb_build_object('id', rp.id, 'address', rp.address, 'unit_type', rp.unit_type, 'city', rp.city) end as rented_property,
           p.created_at,
           (select count(*) from public.showings s
             where s.user_id = p.id and coalesce(s.status, '') <> 'cancelled'
               and (cc.company_id is null or s.company_id = cc.company_id))::int as showings_count,
           ll.lead_stage,
           case when ca.pending then 'pending' when ca.source = 'airtable' then 'activated' else 'web' end as account,
           coalesce(ca.placeholder_email, false) as phone_only
      from public.profiles p
      left join public.company_clients cc on cc.client_id = p.id and (v_company is null or cc.company_id = v_company)
      left join public.companies co on co.id = cc.company_id
      left join lateral (select qq.id, qq.data from public.qualifications qq where qq.user_id = p.id order by qq.updated_at desc nulls last limit 1) q on true
      left join lateral (select ap.id, ap.data from public.applications ap where ap.user_id = p.id order by ap.updated_at desc nulls last, ap.id limit 1) a on true
      left join public.client_pipeline cp on cp.client_id = p.id and cp.company_id = cc.company_id
      left join public.properties pr on pr.id = cc.property_of_interest_id
      left join public.properties rp on rp.id = cp.rented_property_id
      left join public.profiles agent on agent.id = cc.assigned_adviser_id
      left join public.airtable_lead_links ll on ll.user_id = p.id
      left join public.client_accounts ca on ca.user_id = p.id
     where exists (select 1 from public.user_roles ur where ur.user_id = p.id and ur.role = 'client')
       and (v_company is null or cc.company_id is not null)
       and (f_agent = 'all' or (f_agent = 'unassigned' and cc.assigned_adviser_id is null) or cc.assigned_adviser_id::text = f_agent)
       and (f_property = 'all' or (f_property = 'unassigned' and cc.property_of_interest_id is null) or cc.property_of_interest_id::text = f_property)
       and (f_from is null or p.created_at >= f_from)
       and (f_to is null or p.created_at < f_to + 1)
  ), filtered as (
    select * from clients
     where (f_status = 'all' or status = f_status)
       and (f_search = '' or position(f_search in lower(coalesce(name, ''))) > 0
            or position(f_search in lower(coalesce(email, ''))) > 0
            or (regexp_replace(f_search, '\D', '', 'g') <> '' and position(regexp_replace(f_search, '\D', '', 'g') in regexp_replace(coalesce(phone, ''), '\D', '', 'g')) > 0))
       and (f_name = '' or position(f_name in lower(coalesce(name, ''))) > 0)
       and (f_email = '' or position(f_email in lower(coalesce(email, ''))) > 0)
       and (f_phone = '' or position(f_phone in regexp_replace(coalesce(phone, ''), '\D', '', 'g')) > 0)
       and (f_qualification = 'all' or (f_qualification = 'yes') = (qualification_id is not null))
       and (f_application = 'all' or (f_application = 'yes') = (application_id is not null))
       and (f_showing = 'all' or (f_showing = 'yes') = (showings_count > 0))
       and (f_stage = 'all' or (f_stage = 'none' and lead_stage is null) or lead_stage = f_stage)
       and (f_account = 'all' or account = f_account)
  ),
  paged as (select * from filtered order by name nulls last, id, company_name nulls last limit 20 offset (p_page - 1) * 20)
  select jsonb_build_object('rows', coalesce((select jsonb_agg(to_jsonb(paged)) from paged), '[]'::jsonb),
                            'total', (select count(*) from filtered)) into result;
  return result;
end $$;

revoke all on function public.list_clients_page_v2(uuid, jsonb, integer, uuid) from public, anon, authenticated;
grant execute on function public.list_clients_page_v2(uuid, jsonb, integer, uuid) to service_role;

notify pgrst, 'reload schema';
select 'paso 25 listo' as resultado;
