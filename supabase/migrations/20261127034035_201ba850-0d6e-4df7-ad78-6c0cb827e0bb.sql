create table if not exists public.roles (
slug text primary key check (slug ~ '^[a-z0-9_]+$'), name text not null, description text, is_system boolean not null default false, is_active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
grant select, insert, update, delete on public.roles to authenticated; grant all on public.roles to service_role;
alter table public.roles enable row level security;
create policy roles_read_auth on public.roles for select to authenticated using (true);
create policy roles_write_admin on public.roles for all to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
insert into public.roles(slug,name,description,is_system) values ('super_admin','Super Admin','Full access to everything',true),('admin','Admin','Administrator',true),('manager','Manager','Manages all clients and showings',true),('adviser','Adviser','Manages assigned clients',true),('client','Client','Portal client',true) on conflict(slug) do nothing;
insert into public.roles(slug,name,is_system) select distinct ur.role,initcap(replace(ur.role,'_',' ')),false from public.user_roles ur where ur.role not in(select slug from public.roles) on conflict(slug) do nothing;
delete from public.user_roles a using public.user_roles b where a.user_id=b.user_id and a.role=b.role and a.id>b.id;
create unique index if not exists user_roles_user_role_key on public.user_roles(user_id,role);
do $$ begin if not exists(select 1 from pg_constraint where conname='user_roles_role_fkey') then alter table public.user_roles add constraint user_roles_role_fkey foreign key(role) references public.roles(slug) on update cascade; end if; end $$;
create table if not exists public.modules (
key text primary key check(key ~ '^[a-z0-9_]+$'), parent_key text references public.modules(key) on delete set null, name text not null, description text, icon text, path text, sort_order integer not null default 0, show_in_menu boolean not null default true, is_active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
grant select,insert,update,delete on public.modules to authenticated; grant all on public.modules to service_role;
alter table public.modules enable row level security;
create policy modules_read_auth on public.modules for select to authenticated using(true);
create policy modules_write_admin on public.modules for all to authenticated using(public.is_admin(auth.uid())) with check(public.is_admin(auth.uid()));
insert into public.modules(key,name,description,icon,path,sort_order,show_in_menu) values
('clients','Clients','Client list and assignment','bi-people','/admin/clients',40,true),('qualifications','Qualifications','All qualifications','bi-clipboard-check','/admin/qualifications',50,true),('applications','Applications','All rental applications','bi-file-earmark-person','/admin/applications',60,true),('showings','Showings','Showings of assigned clients','bi-calendar-event','/admin/showings',70,true),('showings_all','Showings — All Access','See showings of ALL clients',null,null,71,false),('users','Users','User management','bi-person-gear','/admin/users',80,true),('roles','Roles & Permissions','Role and permission management','bi-shield-lock','/admin/roles',90,true) on conflict(key) do nothing;
create table if not exists public.role_modules(role text not null references public.roles(slug) on update cascade on delete cascade,module_key text not null references public.modules(key) on update cascade on delete cascade,created_at timestamptz not null default now(),primary key(role,module_key));
grant select,insert,update,delete on public.role_modules to authenticated; grant all on public.role_modules to service_role;
alter table public.role_modules enable row level security;
create policy role_modules_read_auth on public.role_modules for select to authenticated using(true);
create policy role_modules_write_admin on public.role_modules for all to authenticated using(public.is_admin(auth.uid())) with check(public.is_admin(auth.uid()));
create table if not exists public.user_module_overrides(user_id uuid not null,module_key text not null references public.modules(key) on update cascade on delete cascade,granted boolean not null,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),primary key(user_id,module_key));
grant select,insert,update,delete on public.user_module_overrides to authenticated; grant all on public.user_module_overrides to service_role;
alter table public.user_module_overrides enable row level security;
create policy overrides_read_own_or_admin on public.user_module_overrides for select to authenticated using(auth.uid()=user_id or public.is_admin(auth.uid()));
create policy overrides_write_admin on public.user_module_overrides for all to authenticated using(public.is_admin(auth.uid())) with check(public.is_admin(auth.uid()));
insert into public.role_modules(role,module_key) values('manager','clients'),('manager','qualifications'),('manager','applications'),('manager','showings'),('manager','showings_all'),('adviser','clients'),('adviser','qualifications'),('adviser','applications'),('adviser','showings') on conflict do nothing;
drop trigger if exists touch_roles_updated_at on public.roles;
create trigger touch_roles_updated_at before update on public.roles for each row execute function public.touch_role_timestamp();
drop trigger if exists touch_modules_updated_at on public.modules;
create trigger touch_modules_updated_at before update on public.modules for each row execute function public.touch_role_timestamp();
drop trigger if exists touch_overrides_updated_at on public.user_module_overrides;
create trigger touch_overrides_updated_at before update on public.user_module_overrides for each row execute function public.touch_role_timestamp();
create or replace function public.protect_system_roles() returns trigger language plpgsql set search_path to 'public' as $$ begin
if tg_op='DELETE' and old.is_system then raise exception 'System roles cannot be deleted'; end if;
if tg_op='UPDATE' and old.is_system and(new.slug is distinct from old.slug or new.is_system is distinct from old.is_system) then raise exception 'System roles cannot be renamed'; end if;
if tg_op='DELETE' then return old; end if; return new; end $$;
drop trigger if exists protect_system_roles on public.roles;
create trigger protect_system_roles before update or delete on public.roles for each row execute function public.protect_system_roles();
create or replace function public.has_role(_uid uuid,_role text) returns boolean language sql stable security definer set search_path to 'public' as $$ select (_uid=auth.uid() or auth.role()='service_role') and exists(select 1 from public.user_roles where user_id=_uid and role=_role); $$;
create or replace function public.has_module(_uid uuid,_module text) returns boolean language sql stable security definer set search_path to 'public' as $$
select (_uid=auth.uid() or auth.role()='service_role') and (exists(select 1 from public.user_roles ur where ur.user_id=_uid and ur.role in('super_admin','admin')) or (exists(select 1 from public.modules m where m.key=_module and m.is_active) and coalesce((select o.granted from public.user_module_overrides o where o.user_id=_uid and o.module_key=_module),exists(select 1 from public.user_roles ur join public.roles r on r.slug=ur.role and r.is_active join public.role_modules rm on rm.role=ur.role where ur.user_id=_uid and rm.module_key=_module) or (_module='showings_all' and exists(select 1 from public.profiles p where p.id=_uid and p.can_view_all_showings is true))))); $$;
create or replace function public.my_modules() returns setof text language sql stable security definer set search_path to 'public' as $$ select m.key from public.modules m where public.has_module(auth.uid(),m.key); $$;
revoke execute on function public.has_role(uuid,text) from public,anon; revoke execute on function public.has_module(uuid,text) from public,anon; revoke execute on function public.my_modules() from public,anon;
grant execute on function public.has_role(uuid,text) to authenticated,service_role; grant execute on function public.has_module(uuid,text) to authenticated,service_role; grant execute on function public.my_modules() to authenticated,service_role;