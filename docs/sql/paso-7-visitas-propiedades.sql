-- =====================================================================
-- PASO 7 — Contador de visitas a propiedades
-- Ejecutar UNA vez en Supabase → SQL Editor → Run. Es idempotente.
-- =====================================================================

create index if not exists property_views_property_time_idx
  on public.property_views (property_id, viewed_at desc);

-- Registra una visita igual que el sistema anterior:
--  * no cuenta a los super admin
--  * una visita por usuario (o por IP si no inició sesión) cada 30 minutos
--  * solo propiedades activas
create or replace function public.track_property_view(
  p_property_id uuid, p_user_id uuid, p_ip text, p_user_agent text
)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_ip text := left(nullif(trim(coalesce(p_ip, '')), ''), 64);
begin
  if p_user_id is not null and exists (
    select 1 from public.user_roles where user_id = p_user_id and role = 'super_admin'
  ) then
    return false;
  end if;

  if not exists (select 1 from public.properties where id = p_property_id and status = 'active') then
    return false;
  end if;

  perform pg_advisory_xact_lock(
    hashtext('view_' || p_property_id::text || coalesce(p_user_id::text, v_ip, ''))
  );

  if exists (
    select 1 from public.property_views v
     where v.property_id = p_property_id
       and v.viewed_at >= now() - interval '30 minutes'
       and (
         (p_user_id is not null and v.user_id = p_user_id)
         or (p_user_id is null and v.user_id is null and v.ip_address is not distinct from v_ip)
       )
  ) then
    return false;
  end if;

  insert into public.property_views (property_id, user_id, ip_address, user_agent, viewed_at)
  values (p_property_id, p_user_id, v_ip, left(coalesce(p_user_agent, ''), 255), now());

  update public.properties
     set views_count = coalesce(views_count, 0) + 1
   where id = p_property_id;

  return true;
end $$;

revoke all on function public.track_property_view(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.track_property_view(uuid, uuid, text, text) to service_role;

-- Estadísticas para el admin (solo service role)
create or replace function public.property_view_stats(p_property_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'total', coalesce((select views_count from public.properties where id = p_property_id), 0),
    'unique_users', (select count(distinct user_id) from public.property_views
                      where property_id = p_property_id and user_id is not null),
    'unique_ips', (select count(distinct ip_address) from public.property_views
                    where property_id = p_property_id and ip_address is not null),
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

revoke all on function public.property_view_stats(uuid) from public, anon, authenticated;
grant execute on function public.property_view_stats(uuid) to service_role;
