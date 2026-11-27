-- Quién editó por última vez
alter table public.qualifications
  add column if not exists last_edited_by uuid references public.profiles(id) on delete set null;

-- Un usuario solo puede tener una qualification (los walk-in tienen user_id null y pueden ser varios)
create unique index if not exists qualifications_user_id_key
  on public.qualifications (user_id) where user_id is not null;

-- Fechas y editor automáticos
create or replace function public.qualifications_audit()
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
  end if;
  return new;
end $$;

drop trigger if exists qualifications_audit on public.qualifications;
create trigger qualifications_audit
  before insert or update on public.qualifications
  for each row execute function public.qualifications_audit();

-- Acceso para quien tenga el módulo 'qualifications' (manager, etc.). Se suma a las políticas existentes.
create policy qual_module_all on public.qualifications
  for all to authenticated
  using (public.has_module(auth.uid(), 'qualifications'))
  with check (public.has_module(auth.uid(), 'qualifications'));