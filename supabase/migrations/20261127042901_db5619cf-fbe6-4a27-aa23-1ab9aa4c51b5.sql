-- 1. Mantener profiles.email igual al email real de la cuenta (auth.users)
create or replace function public.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row execute function public.sync_profile_email();

-- 2. Campos de profiles que el usuario NO puede cambiar por su cuenta:
--    email (solo vía cambio de email de la cuenta), asesor asignado y propiedad de interés.
create or replace function public.protect_profile_managed_fields()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if auth.uid() is not null and not public.is_admin(auth.uid()) then
    if new.assigned_adviser_id is distinct from old.assigned_adviser_id
       or new.property_of_interest_id is distinct from old.property_of_interest_id then
      raise exception 'Not allowed to change client assignment';
    end if;
    if new.email is distinct from old.email
       and new.email is distinct from (select u.email from auth.users u where u.id = new.id) then
      raise exception 'Email must be changed from the account settings';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists protect_profile_managed_fields on public.profiles;
create trigger protect_profile_managed_fields
  before update on public.profiles
  for each row execute function public.protect_profile_managed_fields();

-- 3. Propiedad de interés ligada a properties
update public.profiles p
   set property_of_interest_id = null
 where property_of_interest_id is not null
   and not exists (select 1 from public.properties pr where pr.id = p.property_of_interest_id);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_property_of_interest_id_fkey') then
    alter table public.profiles
      add constraint profiles_property_of_interest_id_fkey
      foreign key (property_of_interest_id) references public.properties(id) on delete set null;
  end if;
end $$;

-- 4. Permiso para asignar agente y propiedad a los clientes
insert into public.modules (key, name, description, icon, path, sort_order, show_in_menu)
values ('clients_assign', 'Clients — Assign', 'Assign agent and property of interest to clients', null, null, 41, false)
on conflict (key) do nothing;

insert into public.role_modules (role, module_key) values ('manager', 'clients_assign')
on conflict do nothing;