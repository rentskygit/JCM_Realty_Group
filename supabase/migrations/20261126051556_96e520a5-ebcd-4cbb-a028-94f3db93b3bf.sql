REVOKE SELECT ON public.properties FROM PUBLIC, anon, authenticated;
DO $$
DECLARE safe_columns text;
BEGIN
 SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) INTO safe_columns FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'properties' AND column_name <> 'internal_restrictions';
 EXECUTE format('GRANT SELECT (%s) ON public.properties TO anon, authenticated', safe_columns);
END $$;
GRANT ALL ON public.properties TO service_role;