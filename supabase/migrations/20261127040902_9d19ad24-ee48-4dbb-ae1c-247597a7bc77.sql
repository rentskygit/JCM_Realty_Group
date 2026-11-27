REVOKE EXECUTE ON FUNCTION public.qualifications_audit() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.qualifications_audit() TO service_role;