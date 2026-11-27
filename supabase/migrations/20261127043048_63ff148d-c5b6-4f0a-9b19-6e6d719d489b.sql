REVOKE EXECUTE ON FUNCTION public.sync_profile_email() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.protect_profile_managed_fields() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_profile_email() TO service_role;
GRANT EXECUTE ON FUNCTION public.protect_profile_managed_fields() TO service_role;
CREATE INDEX IF NOT EXISTS profiles_property_of_interest_idx ON public.profiles(property_of_interest_id);