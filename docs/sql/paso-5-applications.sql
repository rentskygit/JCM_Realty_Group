-- =====================================================================
-- PASO 5 — Applications + cambiar adviser desde Showings
-- Ejecutar UNA vez en Supabase → SQL Editor → Run.
-- Se puede volver a ejecutar sin problema (es idempotente).
-- =====================================================================

-- 1. Quién editó por última vez
alter table public.applications
  add column if not exists last_edited_by uuid
  references public.profiles(id) on delete set null;

-- 2. Fechas, editor y bloqueo de cambio de usuario
create or replace function public.applications_audit()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    new.last_edited_by := auth.uid();
  end if;
  if tg_op = 'INSERT' then
    new.created_at := coalesce(new.created_at, now());
    new.submitted_at := coalesce(new.submitted_at, now());
  else
    new.created_at := old.created_at;
    new.submitted_at := old.submitted_at;
    if new.user_id is distinct from old.user_id then
      raise exception 'The user of an application cannot be changed.';
    end if;
  end if;
  return new;
end $$;

revoke execute on function public.applications_audit() from public, anon, authenticated;
grant execute on function public.applications_audit() to service_role;

drop trigger if exists applications_audit on public.applications;
create trigger applications_audit
  before insert or update on public.applications
  for each row execute function public.applications_audit();

-- 3. Permisos de tabla (igual que qualifications) y acceso por módulo
grant select, insert, update on public.applications to authenticated;
grant all on public.applications to service_role;

drop policy if exists apps_module_all on public.applications;
create policy apps_module_all on public.applications
  for all to authenticated
  using (public.has_module(auth.uid(), 'applications'))
  with check (public.has_module(auth.uid(), 'applications'));

-- 4. Crear / editar applications desde el staff (solo service role)
create or replace function public.save_staff_application(
  p_actor uuid, p_id uuid, p_user_id uuid, p_data jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare v_id uuid;
begin
  if not public.has_module(p_actor, 'applications') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 65536 then
    raise exception 'Invalid application data';
  end if;
  if p_id is null then
    if p_user_id is null then
      raise exception 'Please select a user for this application.';
    end if;
    perform pg_advisory_xact_lock(hashtext('application_' || p_user_id::text));
    if not exists (select 1 from public.user_roles where user_id = p_user_id and role = 'client') then
      raise exception 'The selected user must have the Client role.';
    end if;
    if exists (select 1 from public.applications where user_id = p_user_id) then
      raise exception 'An application for this user already exists.';
    end if;
    insert into public.applications (user_id, data, last_edited_by)
    values (p_user_id, p_data, p_actor)
    returning id into v_id;
  else
    update public.applications
       set data = p_data, last_edited_by = p_actor
     where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Application not found';
    end if;
  end if;
  return v_id;
end $$;

revoke all on function public.save_staff_application(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_staff_application(uuid, uuid, uuid, jsonb) to service_role;

-- 5. Cambiar solo el adviser de un cliente (permiso 'clients_assign', solo service role)
create or replace function public.set_client_adviser(
  p_actor uuid, p_client_id uuid, p_agent_id uuid
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.has_module(p_actor, 'clients_assign') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('access_management'));
  if not exists (select 1 from public.user_roles where user_id = p_client_id and role = 'client') then
    raise exception 'The selected user must have the Client role.';
  end if;
  if p_agent_id is not null and not exists (
    select 1 from public.user_roles
     where user_id = p_agent_id and role in ('super_admin', 'admin', 'adviser', 'manager')
  ) then
    raise exception 'The selected user cannot be assigned as an agent.';
  end if;
  update public.profiles set assigned_adviser_id = p_agent_id where id = p_client_id;
  if not found then
    raise exception 'Client not found';
  end if;
end $$;

revoke all on function public.set_client_adviser(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.set_client_adviser(uuid, uuid, uuid) to service_role;
