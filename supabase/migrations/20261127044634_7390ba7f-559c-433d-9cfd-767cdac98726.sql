create function public.list_showing_clients_page(p_actor uuid, p_search text default '', p_adviser text default 'all', p_min integer default 1, p_sort text default 'latest', p_page integer default 1) returns jsonb language plpgsql set search_path=public as $$
declare v_all boolean; v_result jsonb;
begin
 if auth.role() is distinct from 'service_role' or not public.has_module(p_actor,'showings') then raise exception 'Access denied' using errcode='42501'; end if;
 v_all := public.has_module(p_actor,'showings_all');
 with candidates as (
 select p.id,p.name,p.email,p.assigned_adviser_id,a.name as adviser_name,count(s.id)::integer as total,max(s.created_at) as last_created,
 exists(select 1 from public.qualifications q where q.user_id=p.id) as has_qualification,
 exists(select 1 from public.applications app where app.user_id=p.id) as has_application
 from public.profiles p join public.showings s on s.user_id=p.id left join public.profiles a on a.id=p.assigned_adviser_id
 where exists(select 1 from public.user_roles ur where ur.user_id=p.id and ur.role='client')
 and (v_all or p.assigned_adviser_id=p_actor)
 and (p_search='' or p.name ilike '%'||p_search||'%' or p.email ilike '%'||p_search||'%')
 and (not v_all or p_adviser='all' or (p_adviser='unassigned' and p.assigned_adviser_id is null) or p.assigned_adviser_id::text=p_adviser)
 group by p.id,a.name having count(s.id)>=greatest(p_min,1)
 ), paged as (
 select * from candidates order by case when p_sort='name_asc' then lower(name) end asc nulls last,case when p_sort='showings_desc' then total end desc, last_created desc nulls last,id
 limit 20 offset (greatest(p_page,1)-1)*20
 ) select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(paged)) from paged),'[]'::jsonb),'total',(select count(*) from candidates)) into v_result;
 return v_result;
end $$;
revoke all on function public.list_showing_clients_page(uuid,text,text,integer,text,integer) from public,anon,authenticated;
grant execute on function public.list_showing_clients_page(uuid,text,text,integer,text,integer) to service_role;

create function public.manage_showing_staff(p_actor uuid,p_action text,p_data jsonb) returns uuid language plpgsql set search_path=public as $$
declare v_all boolean; v_client uuid; v_id uuid; v_date date; v_time text; v_status text; v_assigned uuid;
begin
 if auth.role() is distinct from 'service_role' or not public.has_module(p_actor,'showings') then raise exception 'Access denied' using errcode='42501'; end if;
 v_all:=public.has_module(p_actor,'showings_all');
 if p_action='create' then v_client:=(p_data->>'userId')::uuid;
 else
 v_id:=(p_data->>'id')::uuid;
 select user_id into v_client from public.showings where id=v_id for update;
 if not found then raise exception 'Showing not found'; end if;
 end if;
 select assigned_adviser_id into v_assigned from public.profiles where id=v_client for share;
 if not found then raise exception 'Client not found'; end if;
 if not v_all and v_assigned is distinct from p_actor then raise exception 'You can only manage showings for your assigned clients.' using errcode='42501'; end if;
 if p_action='create' then
 if not exists(select 1 from public.user_roles where user_id=v_client and role='client') then raise exception 'Please select a user with the Client role.'; end if;
 if not exists(select 1 from public.properties where id=(p_data->>'propertyId')::uuid and status='active') then raise exception 'This property is not available for showings.'; end if;
 end if;
 if p_action in ('create','reschedule') then
 v_date:=(p_data->>'date')::date; v_time:=p_data->>'time';
 if v_date is null or v_date < (now() at time zone 'America/New_York')::date then raise exception 'The showing date must be today or later.'; end if;
 if v_time is null or not(v_time=any(array['8:00 AM','9:00 AM','10:00 AM','11:00 AM','12:00 PM','1:00 PM','2:00 PM','3:00 PM','4:00 PM','5:00 PM','6:00 PM','7:00 PM','8:00 PM'])) then raise exception 'Please select a valid showing time.'; end if;
 end if;
 if p_action in ('create','status') then
 v_status:=coalesce(p_data->>'status','pending');
 if not(v_status=any(array['pending','confirmed','completed','cancelled'])) then raise exception 'Please select a valid status.'; end if;
 end if;
 if p_action='create' then
 insert into public.showings(user_id,property_id,showing_date,showing_time,status) values(v_client,(p_data->>'propertyId')::uuid,v_date,v_time,v_status) returning id into v_id;
 elsif p_action='reschedule' then update public.showings set showing_date=v_date,showing_time=v_time where id=v_id;
 elsif p_action='status' then update public.showings set status=v_status where id=v_id;
 elsif p_action='delete' then
 if not v_all then raise exception 'Showings All access is required to delete showings.' using errcode='42501'; end if;
 delete from public.showings where id=v_id;
 else raise exception 'Unknown showing action'; end if;
 return v_id;
end $$;
revoke all on function public.manage_showing_staff(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.manage_showing_staff(uuid,text,jsonb) to service_role;