-- Run through the migration tool. Every fixture and mutation rolls back inside
-- a subtransaction; no Auth account is created, changed, or removed.
create function pg_temp.expect_access_error(actor uuid, action text, payload jsonb, message text)
returns void language plpgsql as $$
begin
  begin
    perform public.manage_access(actor, action, payload);
  exception when others then
    if position(message in sqlerrm) = 0 then raise exception 'Unexpected error: %', sqlerrm; end if;
    return;
  end;
  raise exception 'Expected denial: %', message;
end $$;

do $$
declare actor uuid; target uuid; property_id uuid; payload jsonb; profile public.profiles; total integer;
begin
  select count(*) into total from public.profiles;
  if total < 2 then raise exception 'Tests require two existing profiles'; end if;
  select id into actor from public.profiles order by id limit 1;
  select id into target from public.profiles where id<>actor order by id limit 1;
  select id into property_id from public.properties order by id limit 1;
  if property_id is null then raise exception 'Tests require one existing property'; end if;
  select * into profile from public.profiles where id=target;
  payload := jsonb_build_object('id',target,'name',coalesce(profile.name,'Test'),'email',coalesce(profile.email,'test@example.test'),'phone',coalesce(profile.phone,''),'roles',jsonb_build_array('client'),'modules','[]'::jsonb);
  begin
    perform set_config('request.jwt.claims',jsonb_build_object('role','service_role')::text,true);
    delete from public.user_roles where user_id in(actor,target);
    delete from public.user_module_overrides where user_id in(actor,target);
    insert into public.user_roles(user_id,role) values(actor,'super_admin'),(target,'client');

    -- Admin and Super Admin always retain all module access, even with a deny.
    insert into public.user_module_overrides(user_id,module_key,granted) values(actor,'users',false);
    if not public.has_module(actor,'users') then raise exception 'Super Admin lost full access'; end if;
    update public.user_roles set role='admin' where user_id=actor;
    if not public.has_module(actor,'roles') then raise exception 'Admin lost full access'; end if;
    perform pg_temp.expect_access_error(actor,'save_user',payload||jsonb_build_object('roles',jsonb_build_array('super_admin')),'Only a Super Admin');
    update public.user_roles set role='super_admin' where user_id=actor;

    -- Missing module access is enforced on both writes.
    perform pg_temp.expect_access_error(target,'save_user',payload,'Users access required');
    perform pg_temp.expect_access_error(target,'save_role',jsonb_build_object('slug','access_test'),'Roles access required');

    -- Manager defaults, adviser scope, and overrides.
    update public.user_roles set role='manager' where user_id=target;
    if not public.has_module(target,'clients') or not public.has_module(target,'showings_all') then raise exception 'Manager defaults missing'; end if;
    update public.user_roles set role='adviser' where user_id=target;
    if not public.has_module(target,'showings') then raise exception 'Adviser showings missing'; end if;
    insert into public.user_module_overrides(user_id,module_key,granted) values(target,'clients',false),(target,'users',true),(target,'roles',true);
    if public.has_module(target,'clients') or not public.has_module(target,'users') then raise exception 'Override precedence broken'; end if;
    perform pg_temp.expect_access_error(target,'save_user',payload||jsonb_build_object('roles',jsonb_build_array('admin')),'Only administrators');
    perform pg_temp.expect_access_error(target,'save_user',payload||jsonb_build_object('roles',jsonb_build_array('super_admin')),'Only a Super Admin');
    perform pg_temp.expect_access_error(target,'save_role',jsonb_build_object('slug','access_test','name','Access Test','description','','active',true,'create',true,'modules',jsonb_build_array('users')),'Only administrators');

    -- Removing administrator roles is restricted, including self-demotion.
    delete from public.user_roles where user_id=target;
    insert into public.user_roles(user_id,role) values(target,'super_admin');
    update public.user_roles set role='admin' where user_id=actor;
    perform pg_temp.expect_access_error(actor,'save_user',payload,'Only a Super Admin');
    update public.user_roles set role='super_admin' where user_id=actor;
    perform pg_temp.expect_access_error(actor,'save_user',payload||jsonb_build_object('id',actor),'own administrator roles');
    update public.user_roles set role='admin' where user_id=actor;
    perform pg_temp.expect_access_error(actor,'save_user',payload||jsonb_build_object('id',actor),'own administrator roles');
    update public.user_roles set role='super_admin' where user_id=actor;
    update public.user_roles set role='client' where user_id=target;
    perform pg_temp.expect_access_error(actor,'delete_user',jsonb_build_object('id',actor),'cannot delete yourself');
    perform pg_temp.expect_access_error(actor,'save_user',payload||jsonb_build_object('id',actor),'own administrator roles');
    if (select count(*) from public.user_roles where role='super_admin') <> 1 then raise exception 'Last Super Admin removed'; end if;

    -- Role changes clear overrides and empty selections fall back to client.
    update public.user_roles set role='manager' where user_id=target;
    perform public.manage_access(actor,'save_user',payload||jsonb_build_object('roles','[]'::jsonb));
    if not exists(select 1 from public.user_roles where user_id=target and role='client') or exists(select 1 from public.user_module_overrides where user_id=target) then raise exception 'Fallback/reset failed'; end if;
    update public.user_roles set role='manager' where user_id=target;
    perform public.manage_access(actor,'save_user',payload||jsonb_build_object('roles',jsonb_build_array('manager')));
    if not exists(select 1 from public.user_module_overrides where user_id=target and module_key='clients' and granted=false) then raise exception 'Role deny not stored'; end if;
    update public.user_roles set role='client' where user_id=target;
    delete from public.user_module_overrides where user_id=target;
    perform public.manage_access(actor,'save_user',payload||jsonb_build_object('modules',jsonb_build_array('showings')));
    if not exists(select 1 from public.user_module_overrides where user_id=target and module_key='showings' and granted=true) then raise exception 'Additional grant not stored'; end if;

    -- System role protection and custom-role cleanup.
    perform pg_temp.expect_access_error(actor,'delete_role',jsonb_build_object('slug','manager'),'System roles');
    begin
      update public.roles set slug='renamed_manager' where slug='manager';
      raise exception 'System slug changed';
    exception when others then if sqlerrm <> 'System roles cannot be renamed' then raise; end if; end;
    perform public.manage_access(actor,'save_role',jsonb_build_object('slug','access_test','name','Access Test','description','','active',true,'create',true,'modules',jsonb_build_array('showings')));
    update public.user_roles set role='access_test' where user_id=target;
    perform public.manage_access(actor,'delete_role',jsonb_build_object('slug','access_test'));
    if exists(select 1 from public.roles where slug='access_test') or exists(select 1 from public.user_module_overrides where user_id=target) or not exists(select 1 from public.user_roles where user_id=target and role='client') then raise exception 'Role deletion cleanup failed'; end if;

    -- Each dependency independently blocks deletion.
    insert into public.qualifications(user_id) values(target);
    perform pg_temp.expect_access_error(actor,'delete_user',jsonb_build_object('id',target),'qualifications');
    delete from public.qualifications where user_id=target;
    insert into public.applications(user_id) values(target);
    perform pg_temp.expect_access_error(actor,'delete_user',jsonb_build_object('id',target),'applications');
    delete from public.applications where user_id=target;
    insert into public.showings(user_id,property_id,showing_date,showing_time) values(target,property_id,current_date,'10:00');
    perform pg_temp.expect_access_error(actor,'delete_user',jsonb_build_object('id',target),'showings');
    delete from public.showings where user_id=target;
    -- Legacy profiles.role is never overwritten by new role assignments.
    if (select role from public.profiles where id=target) is distinct from profile.role then raise exception 'Legacy role changed'; end if;
    raise sqlstate 'ZX001' using message='Access tests passed; rollback fixtures';
  exception when sqlstate 'ZX001' then
    raise notice 'Access permission assertions passed; all fixtures rolled back';
  end;
end $$;