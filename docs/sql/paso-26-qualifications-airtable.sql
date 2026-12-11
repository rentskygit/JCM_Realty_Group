-- =====================================================================
-- PASO 26 — Qualifications ↔ tabla "Rental Qualifications Screening - INTAKE" de Airtable
-- Ejecutar UNA vez en Supabase → SQL Editor → Run (después del paso 23). Es idempotente.
--
-- * airtable_qualification_links: une cada qualification de la web con su registro de Airtable.
-- * airtable_qualifications_state: desde cuándo buscar cambios y si ya se importó todo.
-- * Solo el servidor (service_role) lee y escribe estas tablas.
-- No cambia permisos existentes: solo agrega tablas y funciones nuevas.
-- =====================================================================

create table if not exists public.airtable_qualification_links (
  qualification_id uuid primary key references public.qualifications(id) on delete cascade,
  record_id text not null unique check (record_id ~ '^rec[A-Za-z0-9]{14}$'),
  airtable_hash text,
  web_hash text,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.airtable_qualification_links enable row level security;
revoke all on public.airtable_qualification_links from anon, authenticated;
grant all on public.airtable_qualification_links to service_role;

create table if not exists public.airtable_qualifications_state (
  id integer primary key default 1 check (id = 1),
  modified_since timestamptz,
  import_done boolean not null default false,
  running_since timestamptz
);
insert into public.airtable_qualifications_state (id) values (1) on conflict do nothing;
alter table public.airtable_qualifications_state enable row level security;
revoke all on public.airtable_qualifications_state from anon, authenticated;
grant all on public.airtable_qualifications_state to service_role;

-- Evita que dos sincronizaciones corran al mismo tiempo
create or replace function public.airtable_qualifications_begin() returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare v boolean;
begin
  update public.airtable_qualifications_state
     set running_since = now()
   where id = 1 and (running_since is null or running_since < now() - interval '10 minutes')
  returning true into v;
  return coalesce(v, false);
end $$;
create or replace function public.airtable_qualifications_end() returns void
language sql security definer set search_path to 'public' as $$
  update public.airtable_qualifications_state set running_since = null where id = 1;
$$;
revoke all on function public.airtable_qualifications_begin(), public.airtable_qualifications_end()
  from public, anon, authenticated;
grant execute on function public.airtable_qualifications_begin(), public.airtable_qualifications_end()
  to service_role;

-- El historial de sincronizaciones también registra las de qualifications
alter table public.airtable_sync_runs drop constraint if exists airtable_sync_runs_trigger_check;
alter table public.airtable_sync_runs
  add constraint airtable_sync_runs_trigger_check
  check (trigger in ('schedule', 'manual', 'save', 'leads', 'qualifications'));

notify pgrst, 'reload schema';
select 'paso 26 listo' as resultado;
