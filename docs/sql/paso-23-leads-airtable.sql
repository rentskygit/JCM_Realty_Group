-- =====================================================================
-- PASO 23 — Clientes ↔ tabla "Leads" de Airtable
-- Ejecutar UNA vez en Supabase → SQL Editor → Run (después del paso 22). Es idempotente.
--
-- * client_accounts: cuentas de clientes creadas desde Airtable (contraseña por defecto),
--   pendientes de activar, login por teléfono y código de verificación por email.
-- * airtable_lead_links: une cada cliente de la web con su lead de Airtable.
-- * Solo el servidor (service_role) lee y escribe estas tablas.
-- =====================================================================

create table if not exists public.client_accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  source text not null default 'web' check (source in ('web', 'airtable')),
  pending boolean not null default false,
  login_phone text unique check (login_phone ~ '^\+[1-9][0-9]{6,14}$'),
  placeholder_email boolean not null default false,
  code_hash text,
  code_email text,
  code_expires_at timestamptz,
  code_attempts integer not null default 0,
  codes_sent integer not null default 0,
  codes_window_start timestamptz,
  activated_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.client_accounts enable row level security;
revoke all on public.client_accounts from anon, authenticated;
grant all on public.client_accounts to service_role;

create table if not exists public.airtable_lead_links (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  record_id text not null unique check (record_id ~ '^rec[A-Za-z0-9]{14}$'),
  record_created_at timestamptz,
  lead_stage text,
  airtable_hash text,
  web_hash text,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.airtable_lead_links enable row level security;
revoke all on public.airtable_lead_links from anon, authenticated;
grant all on public.airtable_lead_links to service_role;

create table if not exists public.airtable_leads_state (
  id integer primary key default 1 check (id = 1),
  modified_since timestamptz,
  running_since timestamptz
);
insert into public.airtable_leads_state (id) values (1) on conflict do nothing;
alter table public.airtable_leads_state enable row level security;
revoke all on public.airtable_leads_state from anon, authenticated;
grant all on public.airtable_leads_state to service_role;

create or replace function public.airtable_leads_begin() returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare v boolean;
begin
  update public.airtable_leads_state
     set running_since = now()
   where id = 1 and (running_since is null or running_since < now() - interval '10 minutes')
  returning true into v;
  return coalesce(v, false);
end $$;
create or replace function public.airtable_leads_end() returns void
language sql security definer set search_path to 'public' as $$
  update public.airtable_leads_state set running_since = null where id = 1;
$$;
revoke all on function public.airtable_leads_begin(), public.airtable_leads_end() from public, anon, authenticated;
grant execute on function public.airtable_leads_begin(), public.airtable_leads_end() to service_role;

-- El historial de sincronizaciones también registra las de leads
alter table public.airtable_sync_runs drop constraint if exists airtable_sync_runs_trigger_check;
alter table public.airtable_sync_runs
  add constraint airtable_sync_runs_trigger_check check (trigger in ('schedule', 'manual', 'save', 'leads'));

notify pgrst, 'reload schema';
select 'paso 23 listo' as resultado;
