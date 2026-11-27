-- All fixtures and role changes roll back within a subtransaction.
CREATE FUNCTION pg_temp.expect_qualification_error(actor uuid, qid uuid, uid uuid, confirm_overwrite boolean, message text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    PERFORM public.save_staff_qualification(actor,qid,uid,'{"name":"Test"}'::jsonb,confirm_overwrite);
  EXCEPTION WHEN OTHERS THEN
    IF position(message IN sqlerrm)=0 THEN RAISE EXCEPTION 'Unexpected error: %',sqlerrm; END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'Expected denial: %',message;
END $$;
DO $$
DECLARE actor uuid; client uuid; first_id uuid; walkin_id uuid; another_id uuid; saved_created timestamptz; saved_submitted timestamptz; original_count integer;
BEGIN
 SELECT id INTO actor FROM public.profiles ORDER BY id LIMIT 1;
 SELECT id INTO client FROM public.profiles WHERE id<>actor ORDER BY id LIMIT 1;
 IF client IS NULL THEN RAISE EXCEPTION 'Tests need two existing profiles'; END IF;
 SELECT count(*) INTO original_count FROM public.qualifications;
 BEGIN
  PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
  DELETE FROM public.user_roles WHERE user_id IN(actor,client);
  DELETE FROM public.user_module_overrides WHERE user_id IN(actor,client);
  INSERT INTO public.user_roles(user_id,role) VALUES(actor,'admin'),(client,'client');
  DELETE FROM public.qualifications WHERE user_id IN(actor,client);
  first_id := public.save_staff_qualification(actor,NULL,client,'{"name":"Linked","has_voucher":false}'::jsonb,false);
  IF (SELECT last_edited_by FROM public.qualifications WHERE id=first_id) IS DISTINCT FROM actor THEN RAISE EXCEPTION 'Staff editor not assigned'; END IF;
  SELECT created_at,submitted_at INTO saved_created,saved_submitted FROM public.qualifications WHERE id=first_id;
  IF saved_created IS NULL OR saved_submitted IS NULL THEN RAISE EXCEPTION 'Missing automatic dates'; END IF;
  PERFORM pg_temp.expect_qualification_error(actor,NULL,client,false,'already has a qualification');
  PERFORM pg_temp.expect_qualification_error(actor,NULL,actor,false,'Client role');
  PERFORM pg_temp.expect_qualification_error(client,NULL,NULL,false,'Access denied');
  walkin_id:=public.save_staff_qualification(actor,NULL,NULL,'{"name":"Walk-in"}'::jsonb,false);
  another_id:=public.save_staff_qualification(actor,NULL,NULL,'{"name":"Second walk-in"}'::jsonb,false);
  IF walkin_id=another_id THEN RAISE EXCEPTION 'Walk-ins must allow multiple registrations'; END IF;
  PERFORM pg_temp.expect_qualification_error(actor,walkin_id,client,false,'Confirm overwrite');
  IF NOT EXISTS(SELECT 1 FROM public.qualifications WHERE id=first_id) THEN RAISE EXCEPTION 'Unconfirmed overwrite deleted the other row'; END IF;
  PERFORM public.save_staff_qualification(actor,walkin_id,client,'{"name":"Replacement"}'::jsonb,true);
  IF EXISTS(SELECT 1 FROM public.qualifications WHERE id=first_id) OR (SELECT user_id FROM public.qualifications WHERE id=walkin_id) IS DISTINCT FROM client THEN RAISE EXCEPTION 'Confirmed overwrite failed'; END IF;
  SELECT created_at,submitted_at INTO saved_created,saved_submitted FROM public.qualifications WHERE id=walkin_id;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',client)::text,true);
  SET LOCAL ROLE authenticated;
  IF (SELECT count(*) FROM public.qualifications WHERE id=walkin_id)<>1 OR EXISTS(SELECT 1 FROM public.qualifications WHERE id=another_id) THEN RAISE EXCEPTION 'Client owner read isolation failed'; END IF;
  UPDATE public.qualifications SET data='{"name":"Owner edit"}'::jsonb,created_at='2000-01-01',submitted_at='2000-01-01' WHERE id=walkin_id;
  IF (SELECT last_edited_by FROM public.qualifications WHERE id=walkin_id) IS DISTINCT FROM client THEN RAISE EXCEPTION 'Owner audit editor failed'; END IF;
  IF (SELECT created_at FROM public.qualifications WHERE id=walkin_id) IS DISTINCT FROM saved_created OR (SELECT submitted_at FROM public.qualifications WHERE id=walkin_id) IS DISTINCT FROM saved_submitted THEN RAISE EXCEPTION 'Original submission dates changed'; END IF;
  IF has_function_privilege('authenticated','public.save_staff_qualification(uuid,uuid,uuid,jsonb,boolean)','EXECUTE') THEN RAISE EXCEPTION 'Client can call privileged RPC'; END IF;
  RESET ROLE;
  PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
  UPDATE public.user_roles SET role='client' WHERE user_id=actor;
  INSERT INTO public.user_module_overrides(user_id,module_key,granted) VALUES(actor,'qualifications',true);
  PERFORM public.save_staff_qualification(actor,NULL,NULL,'{"name":"Module staff"}'::jsonb,false);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',actor)::text,true);
  SET LOCAL ROLE authenticated;
  IF NOT EXISTS(SELECT 1 FROM public.qualifications WHERE id=another_id) THEN RAISE EXCEPTION 'Module staff cannot read qualifications'; END IF;
  RESET ROLE;
  PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
  UPDATE public.user_module_overrides SET granted=false WHERE user_id=actor AND module_key='qualifications';
  PERFORM pg_temp.expect_qualification_error(actor,NULL,NULL,false,'Access denied');
  RAISE SQLSTATE 'ZX001' USING MESSAGE='Qualifications assertions passed';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'Qualifications permission assertions passed; fixtures rolled back';
 END;
 IF (SELECT count(*) FROM public.qualifications)<>original_count THEN RAISE EXCEPTION 'Fixtures leaked'; END IF;
END $$;
