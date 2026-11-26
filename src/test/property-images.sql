-- Read-only checks for database enforcement; divide by zero if a rule is absent.
SELECT 1 / ((EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.property_images'::regclass AND tgname='property_image_count_limit' AND NOT tgisinternal))::int) AS image_limit_trigger_enabled;
SELECT
  1 / ((position('>= 25' IN pg_get_functiondef('public.validate_property_image_count()'::regprocedure))>0)::int) AS image_limit_is_25,
  1 / ((position('FOR UPDATE' IN pg_get_functiondef('public.validate_property_image_count()'::regprocedure))>0)::int) AS simultaneous_changes_lock_property;
SELECT
  1 / ((position('5242880' IN pg_get_functiondef('public.apply_property_images(uuid,uuid[],text[])'::regprocedure))>0)::int) AS server_file_limit_is_5mb,
  1 / ((position('image/gif' IN pg_get_functiondef('public.apply_property_images(uuid,uuid[],text[])'::regprocedure))>0)::int) AS gif_supported,
  1 / ((position('is_primary=true' IN pg_get_functiondef('public.apply_property_images(uuid,uuid[],text[])'::regprocedure))>0)::int) AS primary_image_restored,
  1 / ((NOT has_function_privilege('authenticated','public.apply_property_images(uuid,uuid[],text[])','EXECUTE'))::int) AS clients_cannot_bypass_file_verification,
  1 / ((has_function_privilege('service_role','public.apply_property_images(uuid,uuid[],text[])','EXECUTE'))::int) AS verified_service_can_finalize;