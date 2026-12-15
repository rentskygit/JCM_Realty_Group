-- =====================================================================
-- PASO 35 — Iniciar sesión con el teléfono en cualquier formato
-- Ejecutar en Supabase → SQL Editor. Es idempotente.
--
-- Compara solo los dígitos (los últimos 10), así que sirven "617 555-0201", "(617) 555-0201",
-- "6175550201", "+1 617 555 0201", etc., sin importar cómo quedó guardado el teléfono.
-- Devuelve solo correos para que el servidor intente iniciar sesión con la contraseña;
-- solo la puede usar el servidor (service_role).
-- =====================================================================

create or replace function public.phone_login_emails(p_phone text)
returns setof text
language sql stable security definer set search_path to 'public' as $$
  with d as (select right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10) as tail)
  select email from (
    select p.email
      from public.profiles p, d
     where length(d.tail) >= 7
       and p.email is not null and p.phone is not null
       and right(regexp_replace(p.phone, '\D', '', 'g'), 10) = d.tail
    union
    select p.email
      from public.client_accounts a
      join public.profiles p on p.id = a.user_id, d
     where length(d.tail) >= 7
       and p.email is not null and a.login_phone is not null
       and right(regexp_replace(a.login_phone, '\D', '', 'g'), 10) = d.tail
  ) found
  limit 10;
$$;
revoke all on function public.phone_login_emails(text) from public, anon, authenticated;
grant execute on function public.phone_login_emails(text) to service_role;

-- Para que la búsqueda sea rápida aunque haya miles de clientes
create index if not exists profiles_phone_digits_idx
  on public.profiles ((right(regexp_replace(phone, '\D', '', 'g'), 10)));
create index if not exists client_accounts_login_phone_digits_idx
  on public.client_accounts ((right(regexp_replace(login_phone, '\D', '', 'g'), 10)));

notify pgrst, 'reload schema';

-- Verificación: cambia el número por el de una cuenta de prueba; debe salir su correo
select * from public.phone_login_emails('(617) 555-0201');
