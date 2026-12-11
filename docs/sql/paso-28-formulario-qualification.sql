-- =====================================================================
-- PASO 28 — Formulario de qualification actualizado (como Tally)
-- Ejecutar UNA vez en Supabase → SQL Editor → Run. Es idempotente.
--
-- 1. Showings con franjas de 30 minutos ("9:00am / 9:30am") en lugar de horas en punto.
--    Los showings existentes se convierten a la franja que empieza a la misma hora.
-- 2. Qualifications: las horas de showing y las personas del voucher pasan al formato nuevo.
-- 3. qualification_drafts: progreso guardado de cada usuario (formulario sin terminar).
-- No cambia permisos existentes.
-- =====================================================================

-- ---------- 1. Franjas de showing ----------
create or replace function public.showing_time_slots() returns text[]
language sql immutable set search_path to 'public' as $$
  select array[
    '8:00am / 8:30am','8:30am / 9:00am','9:00am / 9:30am','9:30am / 10:00am',
    '10:00am / 10:30am','10:30am / 11:00am','11:00am / 11:30am','11:30am / 12:00pm',
    '12:00pm / 12:30pm','12:30pm / 1:00pm','1:00pm / 1:30pm','1:30pm / 2:00pm',
    '2:00pm / 2:30pm','2:30pm / 3:00pm','3:00pm / 3:30pm','3:30pm / 4:00pm',
    '4:00pm / 4:30pm','4:30pm / 5:00pm','5:00pm / 5:30pm','5:30pm / 6:00pm',
    '6:00pm / 6:30pm','6:30pm / 7:00pm','7:00pm / 7:30pm','7:30pm / 8:00pm',
    '8:00pm / 8:30pm'
  ]::text[]
$$;
grant execute on function public.showing_time_slots() to anon, authenticated, service_role;

-- "9:00 AM" → "9:00am / 9:30am" (lo demás queda igual)
create or replace function public.showing_slot_from_hour(p text) returns text
language plpgsql immutable set search_path to 'public' as $$
declare m text[]; h int; s int;
begin
  m := regexp_match(trim(coalesce(p, '')), '^(\d{1,2}):00\s*(AM|PM)$', 'i');
  if m is null then return p; end if;
  h := m[1]::int % 12 + case when upper(m[2]) = 'PM' then 12 else 0 end;
  s := h * 60;
  return format('%s:00%s / %s:30%s',
    case when h % 12 = 0 then 12 else h % 12 end, case when h >= 12 then 'pm' else 'am' end,
    case when h % 12 = 0 then 12 else h % 12 end, case when h >= 12 then 'pm' else 'am' end);
end $$;

alter table public.showings drop constraint if exists showings_time_valid;
alter table public.showings drop column if exists time_order;

-- Convierte los showings existentes sin pasar por las reglas de reprogramación
alter table public.showings disable trigger user;
update public.showings
   set showing_time = public.showing_slot_from_hour(showing_time)
 where showing_time ~* '^\d{1,2}:00\s*(AM|PM)$';
alter table public.showings enable trigger user;

alter table public.showings add constraint showings_time_valid
  check (showing_time = any (public.showing_time_slots())) not valid;
alter table public.showings validate constraint showings_time_valid;

-- Columna para ordenar por hora (1 = 8:00am)
alter table public.showings add column if not exists time_order smallint
  generated always as (array_position(public.showing_time_slots(), showing_time)) stored;

-- Crear / reprogramar desde el módulo de showings valida las franjas nuevas
create or replace function public.manage_showing_staff(p_actor uuid, p_action text, p_data jsonb)
returns uuid language plpgsql set search_path to 'public' as $$
declare v_all boolean; v_client uuid; v_id uuid; v_date date; v_time text; v_status text; v_assigned uuid; v_company uuid; v_super boolean;
begin
  if auth.role() is distinct from 'service_role' or not public.has_module(p_actor, 'showings') then raise exception 'Access denied' using errcode = '42501'; end if;
  v_all := public.has_module(p_actor, 'showings_all');
  v_super := exists (select 1 from public.user_roles where user_id = p_actor and role = 'super_admin');
  if p_action = 'create' then
    v_client := (p_data->>'userId')::uuid;
    select public.work_company(id) into v_company from public.properties where id = (p_data->>'propertyId')::uuid and status = 'active';
    if v_company is null then raise exception 'This property is not available for showings.'; end if;
  else
    v_id := (p_data->>'id')::uuid;
    select user_id, company_id into v_client, v_company from public.showings where id = v_id for update;
    if not found then raise exception 'Showing not found'; end if;
  end if;
  if not v_super and not exists (select 1 from public.company_members where user_id = p_actor and company_id = v_company and status = 'active') then
    raise exception 'Showing not found' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = v_client) then raise exception 'Client not found'; end if;
  select assigned_adviser_id into v_assigned from public.company_clients where company_id = v_company and client_id = v_client;
  if not v_all and v_assigned is distinct from p_actor then raise exception 'You can only manage showings for your assigned clients.' using errcode = '42501'; end if;
  if p_action = 'create' then
    if not exists (select 1 from public.user_roles where user_id = v_client and role = 'client') then raise exception 'Please select a user with the Client role.'; end if;
  end if;
  if p_action in ('create', 'reschedule') then
    v_date := (p_data->>'date')::date; v_time := p_data->>'time';
    if v_date is null or v_date < (now() at time zone 'America/New_York')::date then raise exception 'The showing date must be today or later.'; end if;
    if v_time is null or not (v_time = any (public.showing_time_slots())) then raise exception 'Please select a valid showing time.'; end if;
  end if;
  if p_action in ('create', 'status') then
    v_status := coalesce(p_data->>'status', 'pending');
    if not (v_status = any (array['pending','confirmed','completed','cancelled'])) then raise exception 'Please select a valid status.'; end if;
  end if;
  if p_action = 'create' then
    insert into public.showings (user_id, property_id, showing_date, showing_time, status)
    values (v_client, (p_data->>'propertyId')::uuid, v_date, v_time, v_status) returning id into v_id;
  elsif p_action = 'reschedule' then update public.showings set showing_date = v_date, showing_time = v_time where id = v_id;
  elsif p_action = 'status' then update public.showings set status = v_status where id = v_id;
  elsif p_action = 'delete' then
    if not v_all then raise exception 'Showings All access is required to delete showings.' using errcode = '42501'; end if;
    delete from public.showings where id = v_id;
  else raise exception 'Unknown showing action'; end if;
  if v_super then
    perform public.audit_write(p_actor, v_company, 'showing.' || p_action, 'showing', v_id::text, p_data);
  end if;
  return v_id;
end $$;
revoke all on function public.manage_showing_staff(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.manage_showing_staff(uuid, text, jsonb) to service_role;

-- ---------- 2. Qualifications guardadas con el formato anterior ----------
-- Se actualizan sin cambiar la fecha de "última edición".
alter table public.qualifications disable trigger user;
update public.qualifications
   set data = jsonb_set(data, '{showing_time}', to_jsonb(public.showing_slot_from_hour(data->>'showing_time')))
 where data->>'showing_time' ~* '^\d{1,2}:00\s*(AM|PM)$';
update public.qualifications
   set data = jsonb_set(data, '{voucher_household_size}',
         to_jsonb(case when (data->>'voucher_household_size')::numeric >= 5 then '+5'
                       else ((data->>'voucher_household_size')::numeric)::int::text end))
 where jsonb_typeof(data->'voucher_household_size') = 'number'
   and (data->>'voucher_household_size')::numeric >= 1;
alter table public.qualifications enable trigger user;

-- ---------- 3. Progreso guardado del formulario ----------
create table if not exists public.qualification_drafts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 65536),
  page text not null default 'contact'
    check (page in ('contact', 'housing', 'household', 'employment', 'background', 'voucher', 'showing')),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.qualification_drafts enable row level security;
revoke all on public.qualification_drafts from anon, authenticated;
grant all on public.qualification_drafts to service_role;

notify pgrst, 'reload schema';
select 'paso 28 listo' as resultado;
