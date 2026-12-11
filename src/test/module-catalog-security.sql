-- Run through the database migration tool; no records or sessions are created.
-- Each assertion exercises actual module visibility as an authenticated caller.
DO $test$
DECLARE
  actor uuid;
  expected_modules bigint;
  actual_modules bigint;
  old_claims text := current_setting('request.jwt.claims', true);
  old_sub text := current_setting('request.jwt.claim.sub', true);
  old_role text := current_setting('request.jwt.claim.role', true);
BEGIN
  -- An unassigned identity cannot enumerate the module catalog.
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000000","role":"authenticated"}', true);
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000000', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT count(*) INTO actual_modules FROM public.modules;
  EXECUTE 'RESET ROLE';
  IF actual_modules <> 0 THEN RAISE EXCEPTION 'Unassigned caller can read modules'; END IF;

  -- Existing identities see their usable modules. Access managers also see the
  -- active company-module catalog; only Super Admin sees platform-only modules.
  FOR actor IN SELECT DISTINCT user_id FROM public.user_roles LOOP
    PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', actor, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', actor::text, true);
    SELECT count(*) INTO expected_modules FROM public.modules m
      WHERE public.has_module(actor, m.key)
         OR (m.is_active AND NOT m.platform_only
             AND (public.has_module(actor, 'roles') OR public.has_module(actor, 'users')));
    EXECUTE 'SET LOCAL ROLE authenticated';
    SELECT count(*) INTO actual_modules FROM public.modules;
    EXECUTE 'RESET ROLE';
    IF actual_modules <> expected_modules THEN
      RAISE EXCEPTION 'Module visibility differs from caller scope for %: expected %, got %', actor, expected_modules, actual_modules;
    END IF;
  END LOOP;

  PERFORM set_config('request.jwt.claims', coalesce(old_claims, ''), true);
  PERFORM set_config('request.jwt.claim.sub', coalesce(old_sub, ''), true);
  PERFORM set_config('request.jwt.claim.role', coalesce(old_role, ''), true);
END;
$test$;
