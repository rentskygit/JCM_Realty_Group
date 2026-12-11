-- =====================================================================
-- PASO 21 — Página pública "Partner with us": solicitudes de compañías
-- Ejecutar UNA vez en Supabase → SQL Editor → Run (después del paso 20). Es idempotente.
--
-- * Las compañías interesadas (owners / property managers / brokerages) envían una
--   solicitud desde /partners. Solo el servidor guarda y lee las solicitudes.
-- * Super Admin las ve en Companies → Requests y desde ahí crea la empresa.
-- =====================================================================

create table if not exists public.partner_inquiries (
  id uuid primary key default gen_random_uuid(),
  company_name text not null check (length(company_name) between 2 and 200),
  contact_name text not null check (length(contact_name) between 2 and 120),
  email text not null check (length(email) between 5 and 254),
  phone text not null check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  company_type text not null check (company_type in ('owner', 'property_manager', 'brokerage')),
  units integer check (units between 1 and 100000),
  cities text check (length(cities) <= 300),
  message text check (length(message) <= 2000),
  status text not null default 'new' check (status in ('new', 'contacted', 'converted', 'dismissed')),
  company_id uuid references public.companies(id) on delete set null,
  handled_by uuid references public.profiles(id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists partner_inquiries_status_idx on public.partner_inquiries (status, created_at desc);
create index if not exists partner_inquiries_email_idx on public.partner_inquiries (lower(email), created_at desc);
alter table public.partner_inquiries enable row level security;
-- Sin políticas: el navegador no puede leer ni escribir; todo pasa por el servidor.
revoke all on public.partner_inquiries from anon, authenticated;
grant all on public.partner_inquiries to service_role;

notify pgrst, 'reload schema';
select 'paso 21 listo' as resultado;
