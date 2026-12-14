-- =====================================================================
-- PASO 29 — API para las compañías
-- Ejecutar UNA vez en Supabase → SQL Editor → Run. Es idempotente.
--
-- * api_keys: llaves de cada compañía. Solo se guarda la huella (SHA-256) de la llave,
--   nunca la llave completa. Tipo: 'read' (solo lectura) o 'write' (lectura y escritura).
-- * api_request_logs: historial de uso (fecha, método, ruta, resultado, IP).
-- * Solo el servidor (service_role) lee y escribe estas tablas.
-- No cambia permisos existentes.
-- =====================================================================

create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  access text not null check (access in ('read', 'write')),
  prefix text not null check (char_length(prefix) between 8 and 20),
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references public.profiles(id) on delete set null,
  last_used_at timestamptz,
  last_used_ip text
);
create index if not exists api_keys_company_idx on public.api_keys (company_id, created_at desc);
alter table public.api_keys enable row level security;
revoke all on public.api_keys from anon, authenticated;
grant all on public.api_keys to service_role;

create table if not exists public.api_request_logs (
  id bigint generated always as identity primary key,
  key_id uuid references public.api_keys(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  method text not null,
  path text not null,
  status smallint not null,
  ip text,
  duration_ms integer,
  created_at timestamptz not null default now()
);
create index if not exists api_request_logs_key_idx on public.api_request_logs (key_id, created_at desc);
create index if not exists api_request_logs_company_idx on public.api_request_logs (company_id, created_at desc);
alter table public.api_request_logs enable row level security;
revoke all on public.api_request_logs from anon, authenticated;
grant all on public.api_request_logs to service_role;

notify pgrst, 'reload schema';
select 'paso 29 listo' as resultado;
