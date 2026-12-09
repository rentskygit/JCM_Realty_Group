-- =====================================================================
-- PASO 13 — Documentos de la Application (Social Security, pay stubs, credit report)
-- Ejecutar UNA vez en Supabase → SQL Editor → Run. Es idempotente.
--
-- * Los archivos van a un bucket PRIVADO: nadie puede abrirlos con un enlace público.
--   La web genera enlaces temporales (10 minutos) solo para quien tiene permiso.
-- * Cada cliente ve únicamente sus propios archivos.
-- * Ver los archivos de TODOS los clientes requiere el permiso nuevo
--   "Client documents — all clients" (documents_all), que se da por defecto a
--   Admin y Manager. Super Admin siempre lo tiene. Se puede ajustar en Roles & Permissions.
-- =====================================================================

-- 1. Permiso nuevo (no aparece en el menú; se agrupa con Applications)
insert into public.modules (key, name, description, icon, path, sort_order, show_in_menu, parent_key)
values ('documents_all', 'Client documents — all clients',
        'View, upload and delete the documents (Social Security, pay stubs, credit report) of every client',
        'bi-file-earmark-lock', null, 45, false, 'applications')
on conflict (key) do nothing;

insert into public.role_modules (role, module_key) values
  ('admin', 'documents_all'),
  ('manager', 'documents_all')
on conflict do nothing;

-- 2. Tabla de documentos (se guardan en el perfil del usuario, no en la application)
create table if not exists public.application_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('ssn_front', 'ssn_back', 'pay_stub', 'credit_report')),
  storage_path text not null unique,
  file_name text not null check (length(file_name) between 1 and 255),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  sort_order integer not null default 0,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists application_documents_user_idx
  on public.application_documents (user_id, category, sort_order);

alter table public.application_documents enable row level security;
revoke all on public.application_documents from anon, authenticated;
grant select on public.application_documents to authenticated;
grant all on public.application_documents to service_role;

-- Solo lectura por la API: el dueño, o quien tenga documents_all.
-- Subir, ordenar y borrar se hace únicamente desde el servidor (que valida permisos).
drop policy if exists documents_select_own_or_all on public.application_documents;
create policy documents_select_own_or_all on public.application_documents
  for select to authenticated
  using (user_id = auth.uid() or public.has_module(auth.uid(), 'documents_all'));

-- 3. Bucket privado: máximo 10 MB por archivo; solo fotos y PDF
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('application-documents', 'application-documents', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
-- (No se crean políticas de storage para este bucket a propósito: ningún usuario puede
--  leerlo ni escribirlo directamente; todo pasa por el servidor con enlaces temporales.)

-- 4. Que la API de Supabase vea la tabla nueva de inmediato
notify pgrst, 'reload schema';

-- 5. Comprobación: debe mostrar "application_documents" y "1"
select to_regclass('public.application_documents') as tabla,
       (select count(*) from storage.buckets where id = 'application-documents') as bucket;
