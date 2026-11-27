ALTER POLICY roles_read_auth ON public.roles TO authenticated USING (
  EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = (SELECT auth.uid()) AND ur.role = roles.slug)
  OR public.has_module((SELECT auth.uid()), 'roles')
  OR public.has_module((SELECT auth.uid()), 'users')
);
ALTER POLICY role_modules_read_auth ON public.role_modules TO authenticated USING (
  EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = (SELECT auth.uid()) AND ur.role = role_modules.role)
  OR public.has_module((SELECT auth.uid()), 'roles')
  OR public.has_module((SELECT auth.uid()), 'users')
);

-- Run through the database migration tool; no records or sessions are created.
-- Each assertion exercises actual row visibility as an authenticated caller.
DO $test$
DECLARE
  actor uuid;
  expected_roles bigint;
  expected_permissions bigint;
  actual_roles bigint;
  actual_permissions bigint;
  full_catalog boolean;
  old_claims text := current_setting('request.jwt.claims', true);
  old_sub text := current_setting('request.jwt.claim.sub', true);
  old_role text := current_setting('request.jwt.claim.role', true);
BEGIN
  -- An unassigned identity cannot enumerate either catalog.
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000000","role":"authenticated"}', true);
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000000', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT count(*) INTO actual_roles FROM public.roles;
  SELECT count(*) INTO actual_permissions FROM public.role_modules;
  EXECUTE 'RESET ROLE';
  IF actual_roles <> 0 THEN RAISE EXCEPTION 'Unassigned caller can read roles'; END IF;
  IF actual_permissions <> 0 THEN RAISE EXCEPTION 'Unassigned caller can read role permissions'; END IF;

  -- Existing identities keep their own rows; authorized managers keep the catalog.
  FOR actor IN SELECT DISTINCT user_id FROM public.user_roles LOOP
    PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', actor, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', actor::text, true);
    full_catalog := public.has_module(actor, 'roles') OR public.has_module(actor, 'users');
    SELECT count(*) INTO expected_roles FROM public.roles r
      WHERE full_catalog OR EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = actor AND ur.role = r.slug);
    SELECT count(*) INTO expected_permissions FROM public.role_modules rm
      WHERE full_catalog OR EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = actor AND ur.role = rm.role);
    EXECUTE 'SET LOCAL ROLE authenticated';
    SELECT count(*) INTO actual_roles FROM public.roles;
    SELECT count(*) INTO actual_permissions FROM public.role_modules;
    EXECUTE 'RESET ROLE';
    IF actual_roles <> expected_roles THEN RAISE EXCEPTION 'Role visibility differs from caller scope'; END IF;
    IF actual_permissions <> expected_permissions THEN RAISE EXCEPTION 'Role permission visibility differs from caller scope'; END IF;
  END LOOP;
  PERFORM set_config('request.jwt.claims', coalesce(old_claims, ''), true);
  PERFORM set_config('request.jwt.claim.sub', coalesce(old_sub, ''), true);
  PERFORM set_config('request.jwt.claim.role', coalesce(old_role, ''), true);
END;
$test$;