-- =====================================================================
-- PASO 33 — Fotos de propiedades: aceptar la carpeta de la compañía
-- Ejecutar en Supabase → SQL Editor. Es idempotente.
--
-- Desde que existen las compañías, las fotos se suben a "<compañía>/<propiedad>/<archivo>",
-- pero esta función solo aceptaba "<propiedad>/<archivo>" y rechazaba todas las fotos nuevas
-- ("Couldn't save image changes"). Ahora acepta las dos formas, y la carpeta de la compañía
-- tiene que ser la de la compañía dueña de la propiedad. El resto queda igual.
-- =====================================================================

create or replace function public.apply_property_images(
  p_property_id uuid,
  p_delete_ids uuid[],
  p_paths text[]
) returns text[]
language plpgsql security invoker set search_path = public as $$
declare
  removed_paths text[];
  next_order integer;
  first_id uuid;
  item text;
  v_company uuid;
  v_uuid constant text := '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
begin
  select company_id into v_company from public.properties where id = p_property_id for update;
  if not found then raise exception 'Property not found'; end if;
  if cardinality(p_delete_ids) > 25 or cardinality(p_paths) > 25 then
    raise exception 'Max 25 images total';
  end if;
  if exists (select 1 from public.property_images i
              where i.id = any(p_delete_ids) and i.property_id <> p_property_id) then
    raise exception 'Invalid photo removal';
  end if;
  if (select count(*) from public.property_images
       where property_id = p_property_id and not (id = any(p_delete_ids)))
     + (select count(distinct path) from unnest(p_paths) path
         where not exists (select 1 from public.property_images i
                            where i.property_id = p_property_id and i.image_path = path)) > 25 then
    raise exception 'Max 25 images total';
  end if;
  foreach item in array p_paths loop
    if item !~ ('^(' || coalesce(v_company::text || '/', '') || ')?' || p_property_id::text
                || '/' || v_uuid || '\.(jpg|png|webp|gif)$') then
      raise exception 'Invalid image path';
    end if;
    if not exists (select 1 from storage.objects
                    where bucket_id = 'property-media' and name = item
                      and (metadata->>'size')::bigint between 1 and 5242880
                      and metadata->>'mimetype' in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')) then
      raise exception 'Invalid uploaded image';
    end if;
  end loop;
  select coalesce(array_agg(image_path), '{}'::text[]) into removed_paths
    from public.property_images where property_id = p_property_id and id = any(p_delete_ids);
  delete from public.property_images where property_id = p_property_id and id = any(p_delete_ids);
  select coalesce(max(sort_order), -1) + 1 into next_order
    from public.property_images where property_id = p_property_id;
  foreach item in array p_paths loop
    if not exists (select 1 from public.property_images
                    where property_id = p_property_id and image_path = item) then
      insert into public.property_images (property_id, image_path, is_primary, sort_order)
      values (p_property_id, item, false, next_order);
      next_order := next_order + 1;
    end if;
  end loop;
  if not exists (select 1 from public.property_images
                  where property_id = p_property_id and is_primary is true) then
    select id into first_id from public.property_images
     where property_id = p_property_id order by sort_order nulls last, created_at, id limit 1;
    update public.property_images set is_primary = true where id = first_id;
  end if;
  return removed_paths;
end;
$$;

revoke all on function public.apply_property_images(uuid, uuid[], text[]) from public, anon, authenticated;
grant execute on function public.apply_property_images(uuid, uuid[], text[]) to service_role;

notify pgrst, 'reload schema';

-- Verificación: debe devolver una fila con la función
select proname from pg_proc where proname = 'apply_property_images';
