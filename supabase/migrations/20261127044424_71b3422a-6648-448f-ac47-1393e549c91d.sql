revoke execute on function public.showings_guard() from public, anon, authenticated;
grant execute on function public.showings_guard() to service_role;
drop index if exists public.showings_user_date_idx;