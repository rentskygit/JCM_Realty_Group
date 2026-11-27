do $migration$ declare definition text; old_clause text := 'if not actor_admin and exists(select 1 from unnest(selected_modules) k where k in(''users'',''roles'') and not exists(select 1 from public.role_modules where role=slug_value and module_key=k)) then'; new_clause text := 'if not actor_admin and exists(select 1 from unnest(selected_modules) k where k in(''users'',''roles'') and (not exists(select 1 from public.role_modules where role=slug_value and module_key=k) or (role_row.is_active is false and (p_data->>''active'')::boolean))) then'; begin
select pg_get_functiondef('public.manage_access(uuid,text,jsonb)'::regprocedure) into definition;
if position(old_clause in definition)=0 then raise exception 'New access operation does not match expected definition'; end if;
definition := replace(definition,old_clause,new_clause);
definition := replace(definition,'if auth.role() <> ''service_role'' then','if auth.role() is distinct from ''service_role'' then');
execute definition;
end $migration$;

do $tests$
declare actor uuid; target uuid; denied boolean := false;
begin
select id into actor from public.profiles order by id limit 1;
select id into target from public.profiles where id<>actor order by id limit 1;
if actor is null or target is null then raise exception 'Tests require two profiles'; end if;
begin
perform set_config('request.jwt.claims','{"role":"service_role"}',true);
delete from public.user_roles where user_id in(actor,target);
delete from public.user_module_overrides where user_id in(actor,target);
insert into public.user_roles(user_id,role) values(actor,'super_admin'),(target,'adviser');
insert into public.user_module_overrides(user_id,module_key,granted) values(target,'roles',true);
perform public.manage_access(actor,'save_role','{"slug":"activation_test","name":"Activation Test","description":"","create":true,"active":false,"modules":["users"]}'::jsonb);
begin
perform public.manage_access(target,'save_role','{"slug":"activation_test","name":"Activation Test","description":"","create":false,"active":true,"modules":["users"]}'::jsonb);
exception when insufficient_privilege then denied := true; end;
if not denied then raise exception 'Non-admin reactivated sensitive permissions'; end if;
if (select is_active from public.roles where slug='activation_test') then raise exception 'Sensitive role changed'; end if;
raise sqlstate 'ZX001' using message='Activation restriction passed; rollback fixtures';
exception when sqlstate 'ZX001' then raise notice 'Sensitive role activation denied; fixtures rolled back'; end;
end $tests$;