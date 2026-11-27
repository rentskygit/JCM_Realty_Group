-- All fixtures roll back. No Auth account is modified.
CREATE FUNCTION pg_temp.expect_client_error(actor uuid,client uuid,agent uuid,property uuid,message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN BEGIN PERFORM public.assign_client(actor,client,agent,property); EXCEPTION WHEN OTHERS THEN IF position(message IN sqlerrm)=0 THEN RAISE EXCEPTION 'Unexpected error: %',sqlerrm; END IF; RETURN; END; RAISE EXCEPTION 'Expected denial: %',message; END $$;
DO $$
DECLARE actor uuid; client uuid; property uuid; result jsonb; qid uuid; aid uuid; original_email text;
BEGIN
 SELECT id INTO actor FROM public.profiles ORDER BY id LIMIT 1;
 SELECT id,email INTO client,original_email FROM public.profiles WHERE id<>actor ORDER BY id LIMIT 1;
 SELECT id INTO property FROM public.properties ORDER BY id LIMIT 1;
 IF client IS NULL OR property IS NULL THEN RAISE EXCEPTION 'Need two profiles and a property'; END IF;
 BEGIN
  PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
  DELETE FROM public.user_roles WHERE user_id IN(actor,client);
  DELETE FROM public.user_module_overrides WHERE user_id IN(actor,client);
  INSERT INTO public.user_roles(user_id,role) VALUES(actor,'manager'),(client,'client');
  DELETE FROM public.qualifications WHERE user_id=client;
  DELETE FROM public.applications WHERE user_id=client;
  UPDATE public.profiles SET name='Client assertion fixture',phone='',assigned_adviser_id=NULL,property_of_interest_id=NULL WHERE id=client;
  result:=public.list_clients_page(actor,'Client assertion fixture','new','unassigned','unassigned',1);
  IF (result->>'total')::int<>1 OR result->'rows'->0->>'status'<>'new' THEN RAISE EXCEPTION 'New or unassigned filters failed'; END IF;
  INSERT INTO public.qualifications(user_id,data) VALUES(client,'{"phone":"+16175550123","schedule_now":"No"}') RETURNING id INTO qid;
  result:=public.list_clients_page(actor,'Client assertion fixture','qualified','all','all',1);
  IF (result->>'total')::int<>1 OR result->'rows'->0->>'phone'<>'+16175550123' THEN RAISE EXCEPTION 'Qualified status or qualification phone failed'; END IF;
  UPDATE public.qualifications SET data=data||'{"schedule_now":"Yes"}'::jsonb WHERE id=qid;
  result:=public.list_clients_page(actor,'Client assertion fixture','showing','all','all',1);
  IF (result->>'total')::int<>1 THEN RAISE EXCEPTION 'Showing status failed'; END IF;
  INSERT INTO public.applications(user_id,data) VALUES(client,'{"phone":"+442079460123"}') RETURNING id INTO aid;
  result:=public.list_clients_page(actor,'Client assertion fixture','application','all','all',1);
  IF (result->>'total')::int<>1 OR result->'rows'->0->>'application_id'<>aid::text THEN RAISE EXCEPTION 'Application precedence failed'; END IF;
  DELETE FROM public.qualifications WHERE id=qid;
  result:=public.list_clients_page(actor,'Client assertion fixture','application','all','all',1);
  IF result->'rows'->0->>'phone'<>'+442079460123' THEN RAISE EXCEPTION 'Application phone fallback failed'; END IF;
  UPDATE public.profiles SET phone='+16175550100' WHERE id=client;
  result:=public.list_clients_page(actor,'Client assertion fixture','all','all','all',1);
  IF result->'rows'->0->>'phone'<>'+16175550100' THEN RAISE EXCEPTION 'Profile phone priority failed'; END IF;
  PERFORM public.assign_client(actor,client,actor,property);
  result:=public.list_clients_page(actor,'Client assertion fixture','all',actor::text,property::text,1);
  IF (result->>'total')::int<>1 THEN RAISE EXCEPTION 'Assignment filters failed'; END IF;
  PERFORM pg_temp.expect_client_error(actor,client,client,NULL,'cannot be assigned as an agent');
  PERFORM pg_temp.expect_client_error(actor,actor,NULL,NULL,'Client role');
  PERFORM pg_temp.expect_client_error(client,client,NULL,NULL,'Access denied');
  INSERT INTO public.user_module_overrides(user_id,module_key,granted) VALUES(actor,'clients_assign',false);
  PERFORM pg_temp.expect_client_error(actor,client,NULL,NULL,'Access denied');
  IF has_function_privilege('authenticated','public.assign_client(uuid,uuid,uuid,uuid)','EXECUTE') THEN RAISE EXCEPTION 'Client can call privileged RPC'; END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',client)::text,true);
  SET LOCAL ROLE authenticated;
  BEGIN UPDATE public.profiles SET assigned_adviser_id=NULL WHERE id=client; RAISE EXCEPTION 'Assignment changed by client'; EXCEPTION WHEN OTHERS THEN IF position('Not allowed to change client assignment' IN sqlerrm)=0 THEN RAISE; END IF; END;
  BEGIN UPDATE public.profiles SET email='unauthorized@example.test' WHERE id=client; RAISE EXCEPTION 'Email changed directly'; EXCEPTION WHEN OTHERS THEN IF position('Email must be changed from the account settings' IN sqlerrm)=0 THEN RAISE; END IF; END;
  RESET ROLE;
  RAISE SQLSTATE 'ZX001' USING MESSAGE='Client assertions passed';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'Client assertions passed; fixtures rolled back'; END;
END $$;
