CREATE FUNCTION public.list_clients_page(p_actor uuid,p_search text DEFAULT '',p_status text DEFAULT 'all',p_agent text DEFAULT 'all',p_property text DEFAULT 'all',p_page integer DEFAULT 1)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF NOT public.has_module(p_actor,'clients') THEN RAISE EXCEPTION 'Access denied'; END IF;
 IF length(p_search)>100 OR p_page<1 OR p_page>100000 OR p_status NOT IN('all','new','qualified','showing','application') THEN RAISE EXCEPTION 'Invalid filters'; END IF;
 IF p_agent NOT IN('all','unassigned') THEN PERFORM p_agent::uuid; END IF;
 IF p_property NOT IN('all','unassigned') THEN PERFORM p_property::uuid; END IF;
 WITH clients AS (
 SELECT p.id,p.name,p.email,coalesce(nullif(trim(p.phone),''),nullif(trim(q.data->>'phone'),''),nullif(trim(a.data->>'phone'),'')) AS phone,p.assigned_adviser_id,p.property_of_interest_id,q.id AS qualification_id,a.id AS application_id,
 CASE WHEN a.id IS NOT NULL THEN 'application' WHEN q.id IS NOT NULL AND q.data->>'schedule_now'='Yes' THEN 'showing' WHEN q.id IS NOT NULL THEN 'qualified' ELSE 'new' END AS status,
 CASE WHEN pr.id IS NULL THEN NULL ELSE jsonb_build_object('id',pr.id,'address',pr.address,'unit_type',pr.unit_type,'city',pr.city) END AS property,
 CASE WHEN agent.id IS NULL THEN NULL ELSE jsonb_build_object('id',agent.id,'name',agent.name) END AS agent
 FROM public.profiles p
 LEFT JOIN public.qualifications q ON q.user_id=p.id
 LEFT JOIN LATERAL(SELECT ap.id,ap.data FROM public.applications ap WHERE ap.user_id=p.id ORDER BY ap.updated_at DESC NULLS LAST,ap.id LIMIT 1) a ON true
 LEFT JOIN public.properties pr ON pr.id=p.property_of_interest_id
 LEFT JOIN public.profiles agent ON agent.id=p.assigned_adviser_id
 WHERE EXISTS(SELECT 1 FROM public.user_roles ur WHERE ur.user_id=p.id AND ur.role='client')
 AND (p_search='' OR position(lower(p_search) IN lower(coalesce(p.name,'')))>0 OR position(lower(p_search) IN lower(coalesce(p.email,'')))>0)
 AND (p_agent='all' OR (p_agent='unassigned' AND p.assigned_adviser_id IS NULL) OR p.assigned_adviser_id::text=p_agent)
 AND (p_property='all' OR (p_property='unassigned' AND p.property_of_interest_id IS NULL) OR p.property_of_interest_id::text=p_property)
 ), filtered AS(SELECT * FROM clients WHERE p_status='all' OR status=p_status), paged AS(SELECT * FROM filtered ORDER BY name NULLS LAST,id LIMIT 20 OFFSET (p_page-1)*20)
 SELECT jsonb_build_object('rows',coalesce((SELECT jsonb_agg(to_jsonb(paged)) FROM paged),'[]'::jsonb),'total',(SELECT count(*) FROM filtered)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.list_clients_page(uuid,text,text,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.list_clients_page(uuid,text,text,text,text,integer) TO service_role;
CREATE FUNCTION public.assign_client(p_actor uuid,p_client_id uuid,p_agent_id uuid,p_property_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
 IF NOT public.has_module(p_actor,'clients') OR NOT public.has_module(p_actor,'clients_assign') THEN RAISE EXCEPTION 'Access denied'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('access_management'));
 IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=p_client_id AND role='client') THEN RAISE EXCEPTION 'The selected user must have the Client role.'; END IF;
 IF p_agent_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=p_agent_id AND role IN('super_admin','admin','adviser','manager')) THEN RAISE EXCEPTION 'The selected user cannot be assigned as an agent.'; END IF;
 IF p_property_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.properties WHERE id=p_property_id FOR KEY SHARE) THEN RAISE EXCEPTION 'The selected property does not exist.'; END IF;
 UPDATE public.profiles SET assigned_adviser_id=p_agent_id,property_of_interest_id=p_property_id WHERE id=p_client_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Client not found'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.assign_client(uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.assign_client(uuid,uuid,uuid,uuid) TO service_role;