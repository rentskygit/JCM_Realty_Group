-- =====================================================================
-- PASO 14 — Notas internas de clientes (sección "Notes" de la vista del cliente)
-- Ejecutar UNA vez en Supabase → SQL Editor → Run. Es idempotente.
--
-- * Solo el staff con el módulo Clients puede ver y escribir notas (desde el servidor).
-- * Los clientes nunca ven estas notas: la tabla no se puede leer desde el navegador.
-- * Cada nota la puede borrar su autor, o un Admin / Super Admin.
-- =====================================================================

create table if not exists public.client_notes (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  body text not null check (length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists client_notes_client_idx on public.client_notes (client_id, created_at desc);

alter table public.client_notes enable row level security;
revoke all on public.client_notes from anon, authenticated;
grant all on public.client_notes to service_role;
-- (Sin políticas para usuarios a propósito: todo pasa por el servidor, que valida permisos.)

notify pgrst, 'reload schema';

-- Comprobación: debe mostrar "client_notes"
select to_regclass('public.client_notes') as tabla;
