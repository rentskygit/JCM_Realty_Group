-- =====================================================================
-- PASO 22 — Sincronización de propiedades con Airtable ("Available Aparments")
-- Ejecutar UNA vez en Supabase → SQL Editor → Run (después del paso 21). Es idempotente.
--
-- * Estado nuevo de propiedad "to_edit" (To edit): llegó de Airtable y falta completarla.
--   No se publica en Apartments hasta que alguien la complete y la ponga Active.
-- * airtable_property_links: une cada registro de Airtable con su propiedad de la web.
-- * airtable_sync_runs: historial de cada sincronización.
-- * La tarea programada (cada 5 minutos) se crea en el ARCHIVO APARTE
--   paso-22b-airtable-tarea.sql, después de guardar la clave secreta.
-- =====================================================================

-- ---------- 1. Estado "to_edit" ----------
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.properties'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.properties drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.properties
  add constraint properties_status_check check (status in ('active', 'inactive', 'rented', 'to_edit')) not valid;

-- ---------- 2. Vínculo registro de Airtable ↔ propiedad ----------
create table if not exists public.airtable_property_links (
  record_id text primary key check (record_id ~ '^rec[A-Za-z0-9]{14}$'),
  -- Si la propiedad se elimina en la web, el vínculo queda (sin propiedad) para no volver a importarla.
  property_id uuid unique references public.properties(id) on delete set null,
  tt_property_id bigint,
  airtable_status text,
  airtable_hash text,
  web_hash text,
  airtable_modified_at timestamptz,
  listing_url text,
  application_url text,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists airtable_property_links_property_idx on public.airtable_property_links (property_id);
alter table public.airtable_property_links enable row level security;
revoke all on public.airtable_property_links from anon, authenticated;
grant all on public.airtable_property_links to service_role;

-- ---------- 3. Historial de sincronizaciones ----------
create table if not exists public.airtable_sync_runs (
  id uuid primary key default gen_random_uuid(),
  trigger text not null check (trigger in ('schedule', 'manual', 'save')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  imported integer not null default 0,
  updated_web integer not null default 0,
  updated_airtable integer not null default 0,
  created_airtable integer not null default 0,
  pending integer not null default 0,
  errors jsonb not null default '[]'::jsonb
);
create index if not exists airtable_sync_runs_started_idx on public.airtable_sync_runs (started_at desc);
alter table public.airtable_sync_runs enable row level security;
revoke all on public.airtable_sync_runs from anon, authenticated;
grant all on public.airtable_sync_runs to service_role;

-- ---------- 4. Evita dos sincronizaciones al mismo tiempo ----------
create table if not exists public.airtable_sync_state (
  id integer primary key default 1 check (id = 1),
  running_since timestamptz
);
insert into public.airtable_sync_state (id) values (1) on conflict do nothing;
alter table public.airtable_sync_state enable row level security;
revoke all on public.airtable_sync_state from anon, authenticated;
grant all on public.airtable_sync_state to service_role;

create or replace function public.airtable_sync_begin() returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare v boolean;
begin
  update public.airtable_sync_state
     set running_since = now()
   where id = 1 and (running_since is null or running_since < now() - interval '10 minutes')
  returning true into v;
  return coalesce(v, false);
end $$;
create or replace function public.airtable_sync_end() returns void
language sql security definer set search_path to 'public' as $$
  update public.airtable_sync_state set running_since = null where id = 1;
$$;
revoke all on function public.airtable_sync_begin(), public.airtable_sync_end() from public, anon, authenticated;
grant execute on function public.airtable_sync_begin(), public.airtable_sync_end() to service_role;

notify pgrst, 'reload schema';
select 'paso 22 listo' as resultado;
