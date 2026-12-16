-- =====================================================================
-- PASO 38 — Módulos habilitados por compañía (y API)
-- Ejecutar en Supabase → SQL Editor. Es idempotente.
--
-- El Super Admin elige en Companies qué módulos puede usar cada compañía. Si no se ha elegido
-- nada, sigue como hasta ahora: JCM (operadora) tiene todos y las socias solo los permitidos
-- para socias (Properties, Application reviews, Company activity). "api" = página de API.
-- Una compañía suspendida no usa ningún módulo (ni la API).
-- =====================================================================

create table if not exists public.company_module_settings (
  company_id uuid not null references public.companies(id) on delete cascade,
  module_key text not null,
  enabled boolean not null,
  updated_at timestamptz not null default now(),
  primary key (company_id, module_key)
);
alter table public.company_module_settings enable row level security;
revoke all on public.company_module_settings from anon, authenticated;
grant all on public.company_module_settings to service_role;

-- Igual que la versión del paso 19, más la configuración por compañía
create or replace function public.has_module(_uid uuid, _module text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select (_uid = auth.uid() or auth.role() = 'service_role') and (
    exists (select 1 from public.user_roles ur where ur.user_id = _uid and ur.role = 'super_admin')
    or exists (
      select 1
        from public.company_members cm
        join public.companies c on c.id = cm.company_id
        join public.modules m on m.key = _module and m.is_active and not m.platform_only
       where cm.user_id = _uid and cm.status = 'active' and c.status <> 'suspended'
         and coalesce(
               (select s.enabled from public.company_module_settings s
                 where s.company_id = cm.company_id and s.module_key = _module),
               c.is_operator or m.partner_allowed)
         and (cm.role = 'admin' or cm.is_owner
              or coalesce(
                   (select o.granted from public.user_module_overrides o where o.user_id = _uid and o.module_key = _module),
                   exists (select 1 from public.company_roles r
                             join public.company_role_modules rm on rm.company_id = r.company_id and rm.role = r.slug
                            where r.company_id = cm.company_id and r.slug = cm.role and r.is_active and rm.module_key = _module)
                   or (_module = 'showings_all' and exists (select 1 from public.profiles p where p.id = _uid and p.can_view_all_showings is true))))
    ));
$$;

-- ¿La compañía puede usar la API? (activa y con la API habilitada; por defecto sí)
create or replace function public.company_api_enabled(_company uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.companies c
     where c.id = _company and c.status = 'active'
       and coalesce((select s.enabled from public.company_module_settings s
                      where s.company_id = c.id and s.module_key = 'api'), true)
  );
$$;
revoke all on function public.company_api_enabled(uuid) from public, anon, authenticated;
grant execute on function public.company_api_enabled(uuid) to service_role;

notify pgrst, 'reload schema';

-- Verificación: debe salir la tabla vacía (aún no hay cambios) sin error
select * from public.company_module_settings limit 5;
