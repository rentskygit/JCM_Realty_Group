-- Fecha de última modificación
alter table public.showings
  add column if not exists updated_at timestamptz not null default now();

-- Solo se permiten estos horarios
alter table public.showings drop constraint if exists showings_time_valid;
alter table public.showings add constraint showings_time_valid check (
  showing_time = any (array[
    '8:00 AM','9:00 AM','10:00 AM','11:00 AM','12:00 PM','1:00 PM','2:00 PM',
    '3:00 PM','4:00 PM','5:00 PM','6:00 PM','7:00 PM','8:00 PM'
  ]::text[])
);

-- Columna para ordenar por hora correctamente ("10:00 AM" después de "9:00 AM")
alter table public.showings add column if not exists time_order smallint
  generated always as (array_position(array[
    '8:00 AM','9:00 AM','10:00 AM','11:00 AM','12:00 PM','1:00 PM','2:00 PM',
    '3:00 PM','4:00 PM','5:00 PM','6:00 PM','7:00 PM','8:00 PM'
  ]::text[], showing_time)) stored;

create index if not exists showings_user_date_idx on public.showings (user_id, showing_date);

-- Reglas de negocio que se cumplen siempre, sin importar desde dónde se escriba
create or replace function public.showings_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid      uuid := auth.uid();
  v_today    date := (now() at time zone 'America/New_York')::date;
  v_is_staff boolean := false;
  v_count    integer;
begin
  if v_uid is not null then
    v_is_staff := public.is_admin(v_uid) or public.has_module(v_uid, 'showings');
  end if;

  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  new.status := coalesce(new.status, 'pending');

  -- Clientes (sin permisos de staff)
  if v_uid is not null and not v_is_staff then
    if new.user_id is distinct from v_uid then
      raise exception 'You can only manage your own showings.';
    end if;

    if tg_op = 'INSERT' then
      new.status := 'pending';
      if not exists (select 1 from public.qualifications q where q.user_id = v_uid) then
        raise exception 'You must complete your qualification before scheduling a showing.';
      end if;
      if not exists (select 1 from public.properties p where p.id = new.property_id and p.status = 'active') then
        raise exception 'This property is not available for showings.';
      end if;
    else
      if new.status      is distinct from old.status
         or new.property_id is distinct from old.property_id
         or new.user_id     is distinct from old.user_id
         or new.notes       is distinct from old.notes then
        raise exception 'You can only change the date and time of your showing.';
      end if;
      if old.status in ('completed', 'cancelled')
         and (new.showing_date is distinct from old.showing_date
              or new.showing_time is distinct from old.showing_time) then
        raise exception 'This showing can no longer be rescheduled.';
      end if;
    end if;
  end if;

  -- No se puede crear ni reprogramar en el pasado
  if tg_op = 'INSERT' or new.showing_date is distinct from old.showing_date then
    if new.showing_date < v_today then
      raise exception 'The showing date must be today or later.';
    end if;
  end if;

  -- Máximo 3 showings por cliente y por día
  if tg_op = 'INSERT'
     or new.showing_date is distinct from old.showing_date
     or new.user_id is distinct from old.user_id then
    perform pg_advisory_xact_lock(hashtext(new.user_id::text || new.showing_date::text));
    select count(*) into v_count
      from public.showings s
     where s.user_id = new.user_id
       and s.showing_date = new.showing_date
       and s.id <> new.id;
    if v_count >= 3 then
      raise exception 'This client already has 3 showings on that day.';
    end if;
  end if;

  return new;
end $$;

drop trigger if exists showings_guard on public.showings;
create trigger showings_guard
  before insert or update on public.showings
  for each row execute function public.showings_guard();