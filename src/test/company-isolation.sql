-- Phase 1 isolation assertions. Everything runs in one transaction that is always rolled
-- back (the final RAISE), so no fixture is left behind. The results travel in the message.
do $$
declare
  jcm uuid; b uuid := gen_random_uuid(); bprop uuid; jprop uuid; jshow uuid;
  staff_b uuid := 'c8157e31-63d1-48ee-b7c5-20ad9a7a6891';   -- moved to company B for the test
  staff_jcm uuid := 'fe4caa94-08f3-4a32-a381-5f5b603b295a';
  super uuid := 'c9a97ab2-d1c9-48f4-8f8c-2ec9921f6fb5';
  client uuid := 'be65ba98-1933-492c-a281-d877a8cc4f0c';
  r jsonb := '{}'; n integer; denied boolean; total_props integer;
begin
  select id into jcm from public.companies where slug = 'jcm-realty-group';
  select id into jprop from public.properties where company_id = jcm order by created_at limit 1;
  select id into jshow from public.showings where company_id = jcm limit 1;
  insert into public.companies (id, name, slug, type, status) values (b, 'Test Co B', 'test-co-b', 'owner', 'active');
  insert into public.company_roles (company_id, slug, name, is_system) values (b, 'admin', 'Admin', true);
  update public.company_members set company_id = b, role = 'admin' where user_id = staff_b;
  insert into public.properties (company_id, slug, address, zip_code, unit_type, status)
  values (b, 'test-b-prop', '1 B St', '02110', '1BR', 'inactive') returning id into bprop;
  update public.properties set status = 'inactive' where id = jprop;
  select count(*) into total_props from public.properties;

  -- ===== Admin of company B, through the API (row level security) =====
  perform set_config('request.jwt.claims', json_build_object('sub', staff_b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r := r || jsonb_build_object(
    'B is in company B', public.my_company_id() = b,
    'B hidden JCM properties visible (0)', (select count(*) from public.properties where company_id = jcm and status <> 'active'),
    'B own properties (1)', (select count(*) from public.properties where company_id = b),
    'B showings visible (0)', (select count(*) from public.showings),
    'B client statuses visible (0)', (select count(*) from public.client_pipeline),
    'B client history visible (0)', (select count(*) from public.client_status_events),
    'B client notes visible (0)', (select count(*) from public.client_notes),
    'B applications visible (0)', (select count(*) from public.applications),
    'B qualifications visible (0)', (select count(*) from public.qualifications),
    'B documents visible (0)', (select count(*) from public.application_documents),
    'B profiles visible (1 = self)', (select count(*) from public.profiles),
    'B staff visible (1 = self)', (select count(*) from public.company_members),
    'B clients visible (0)', (select count(*) from public.company_clients),
    'B companies visible (1)', (select count(*) from public.companies),
    'B JCM roles visible (0)', (select count(*) from public.company_roles where company_id = jcm),
    'B JCM permissions visible (0)', (select count(*) from public.company_role_modules where company_id = jcm),
    'B audit rows visible (0)', (select count(*) from public.audit_log),
    'B property views visible (0)', (select count(*) from public.property_views),
    'B has Properties in own company', public.has_module(staff_b, 'properties'),
    'B has Audit log (false)', public.has_module(staff_b, 'audit_log'),
    'B is platform admin (false)', public.is_platform_admin(staff_b));
  update public.properties set address = 'HACKED' where company_id = jcm; get diagnostics n = row_count;
  r := r || jsonb_build_object('B rows changed in JCM properties (0)', n);
  delete from public.properties where company_id = jcm; get diagnostics n = row_count;
  r := r || jsonb_build_object('B rows deleted in JCM properties (0)', n);
  update public.showings set status = 'cancelled'; get diagnostics n = row_count;
  r := r || jsonb_build_object('B showings changed (0)', n);
  delete from public.property_images where property_id in (select id from public.properties where company_id = jcm); get diagnostics n = row_count;
  r := r || jsonb_build_object('B JCM photos deleted (0)', n);
  begin insert into public.properties (company_id, slug, address, zip_code, unit_type, status) values (jcm, 'x-hack', 'x', '02110', '1BR', 'active'); denied := false;
  exception when others then denied := true; end;
  r := r || jsonb_build_object('B blocked creating a JCM property', denied);
  begin insert into public.property_categories (company_id, name, slug) values (jcm, 'x', 'x-hack'); denied := false;
  exception when others then denied := true; end;
  r := r || jsonb_build_object('B blocked creating a JCM category', denied);
  begin update public.properties set company_id = jcm where id = bprop; denied := false;
  exception when others then denied := true; end;
  r := r || jsonb_build_object('B blocked moving a property to JCM', denied);
  begin insert into public.user_roles (user_id, role) values (staff_b, 'super_admin'); denied := false;
  exception when others then denied := true; end;
  r := r || jsonb_build_object('B blocked giving itself Super Admin', denied);
  update public.user_roles set role = 'super_admin' where user_id = staff_b; get diagnostics n = row_count;
  r := r || jsonb_build_object('B role rows changed to Super Admin (0)', n);
  begin insert into public.company_members (company_id, user_id, role) values (jcm, client, 'admin'); denied := false;
  exception when others then denied := true; end;
  r := r || jsonb_build_object('B blocked adding staff to JCM', denied);
  begin insert into public.client_notes (company_id, client_id, author_id, body) values (jcm, client, staff_b, 'x'); denied := false;
  exception when others then denied := true; end;
  r := r || jsonb_build_object('B blocked writing a JCM client note', denied);
  begin insert into public.audit_log (action, entity) values ('x', 'x'); denied := false;
  exception when others then denied := true; end;
  r := r || jsonb_build_object('B blocked writing the audit log', denied);

  -- ===== JCM staff keep seeing their data =====
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', staff_jcm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r := r || jsonb_build_object(
    'JCM properties visible (all of JCM)', (select count(*) from public.properties where company_id = jcm) = total_props - 1,
    'JCM sees B hidden property (0)', (select count(*) from public.properties where company_id = b),
    'JCM showings visible', (select count(*) from public.showings),
    'JCM client statuses visible', (select count(*) from public.client_pipeline));

  -- ===== A client only sees their own data =====
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', client, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r := r || jsonb_build_object(
    'Client profiles visible (1 = self)', (select count(*) from public.profiles),
    'Client sees other clients data (0)', (select count(*) from public.applications where user_id <> client)
       + (select count(*) from public.qualifications where user_id is distinct from client)
       + (select count(*) from public.showings where user_id <> client)
       + (select count(*) from public.application_documents where user_id <> client),
    'Client sees inactive properties (0)', (select count(*) from public.properties where status <> 'active'),
    'Client sees staff, statuses, notes (0)', (select count(*) from public.company_members) + (select count(*) from public.client_pipeline) + (select count(*) from public.client_notes));

  -- ===== Visitors: only active listings, of every company =====
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  r := r || jsonb_build_object(
    'Visitor sees only active listings', (select count(*) from public.properties where status <> 'active') = 0,
    'Visitor active listings', (select count(*) from public.properties));

  -- ===== Super Admin: everything, in every company =====
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', super, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r := r || jsonb_build_object(
    'Super Admin sees every property', (select count(*) from public.properties) = total_props,
    'Super Admin companies (2)', (select count(*) from public.companies),
    'Super Admin has every module', public.has_module(super, 'audit_log') and public.has_module(super, 'properties'));
  update public.properties set address = address where company_id = b; get diagnostics n = row_count;
  r := r || jsonb_build_object('Super Admin can edit a B property (1)', n);

  -- ===== Server functions (called with the service role after the permission check) =====
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := r || jsonb_build_object(
    'B client list total (0)', (public.list_clients_page(staff_b, '', 'all', 'all', 'all', 1, null)->>'total')::int,
    'B asking for JCM still gets own (0)', (public.list_clients_page(staff_b, '', 'all', 'all', 'all', 1, jcm)->>'total')::int,
    'JCM client list total', (public.list_clients_page(staff_jcm, '', 'all', 'all', 'all', 1, null)->>'total')::int,
    'Super Admin all companies total', (public.list_clients_page(super, '', 'all', 'all', 'all', 1, null)->>'total')::int,
    'Super Admin inside B total (0)', (public.list_clients_page(super, '', 'all', 'all', 'all', 1, b)->>'total')::int,
    'B showings list total (0)', (public.list_showing_clients_page(staff_b, '', 'all', 1, 'latest', 1, jcm)->>'total')::int);
  begin perform public.set_client_status(staff_b, client, 'approved', null, jcm); denied := false;
  exception when others then denied := true; end;
  r := r || jsonb_build_object('B blocked changing a JCM client status', denied);
  begin perform public.release_property_rental(staff_b, jprop, 'active'); denied := false;
  exception when others then denied := true; end;
  r := r || jsonb_build_object('B blocked releasing a JCM rental', denied);
  if jshow is not null then
    begin perform public.manage_showing_staff(staff_b, 'status', jsonb_build_object('id', jshow, 'status', 'cancelled')); denied := false;
    exception when others then denied := true; end;
    r := r || jsonb_build_object('B blocked changing a JCM showing', denied);
  end if;
  begin perform public.assign_client(staff_b, client, staff_b, null, jcm); denied := false;
  exception when others then denied := true; end;
  r := r || jsonb_build_object('B blocked assigning a JCM client', denied);
  begin perform public.manage_access(staff_b, 'save_user', jsonb_build_object('id', staff_jcm, 'name', 'x', 'email', 'x@x.test', 'phone', '', 'roles', jsonb_build_array('client'), 'modules', '[]'::jsonb, 'company', jcm)); denied := false;
  exception when others then denied := true; end;
  r := r || jsonb_build_object('B blocked editing JCM staff', denied);
  begin perform public.manage_access(staff_b, 'save_role', jsonb_build_object('slug', 'manager', 'name', 'x', 'description', '', 'active', true, 'modules', '[]'::jsonb, 'create', false, 'company', jcm)); denied := false;
  exception when others then denied := true; end;
  r := r || jsonb_build_object('B blocked editing a JCM role', denied);
  begin perform public.manage_access(super, 'save_user', jsonb_build_object('id', staff_jcm, 'name', 'x', 'email', 'x@x.test', 'phone', '', 'roles', jsonb_build_array('super_admin'), 'modules', '[]'::jsonb)); denied := false;
  exception when others then denied := true; end;
  r := r || jsonb_build_object('Nobody can assign Super Admin from the app', denied);
  begin perform public.save_property_form(null, jsonb_build_object('company_id', b, 'category_id', (select id from public.property_categories where company_id = jcm limit 1), 'slug', 'x-cross', 'address', 'x', 'zip_code', '02110', 'unit_type', '1BR', 'status', 'inactive'), '{}', '{}'); denied := false;
  exception when others then denied := true; end;
  r := r || jsonb_build_object('A property cannot use another company category', denied);

  -- Super Admin acts inside JCM and it is recorded
  perform public.set_client_status(super, client, 'approved', null, jcm);
  r := r || jsonb_build_object(
    'Super Admin changed a JCM client status', (select status from public.client_pipeline where company_id = jcm and client_id = client),
    'Audit log recorded it', exists (select 1 from public.audit_log where actor_id = super and company_id = jcm and action = 'client.status' and entity_id = client::text));
  -- A new role in B does not appear in JCM
  perform public.manage_access(staff_b, 'save_role', jsonb_build_object('slug', 'leasing_agent', 'name', 'Leasing Agent', 'description', '', 'active', true, 'modules', jsonb_build_array('clients', 'showings'), 'create', true));
  r := r || jsonb_build_object(
    'B created its own role', exists (select 1 from public.company_roles where company_id = b and slug = 'leasing_agent'),
    'That role does not exist in JCM', not exists (select 1 from public.company_roles where company_id = jcm and slug = 'leasing_agent'));

  raise exception 'ISOLATION_RESULTS %', r::text;
end $$;
