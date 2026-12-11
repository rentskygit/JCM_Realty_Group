-- =====================================================================
-- PASO 20 — Categorías únicas para todas las compañías (solo JCM las define)
-- Ejecutar UNA vez en Supabase → SQL Editor → Run (después del paso 19). Es idempotente.
--
-- * Las categorías son las de JCM Realty Group (empresa operadora) y las usan todas las compañías.
-- * Solo JCM (con el permiso Categories) y Super Admin crean, editan o eliminan categorías.
-- * El módulo Categories ya no aparece para las compañías socias.
-- =====================================================================

-- Las socias ya no tienen el módulo Categories
update public.modules set partner_allowed = false where key = 'categories';

-- Todas las compañías leen las categorías de JCM; solo JCM las escribe
drop policy if exists categories_read_company on public.property_categories;
create policy categories_read_company on public.property_categories for select to authenticated
  using (public.is_platform_admin(auth.uid())
         or company_id = public.my_company_id()
         or company_id = public.operator_company());
drop policy if exists categories_write_company on public.property_categories;
create policy categories_write_company on public.property_categories for all to authenticated
  using (public.has_company_module(company_id, 'categories') and company_id = coalesce(public.operator_company(), company_id))
  with check (public.has_company_module(company_id, 'categories') and company_id = coalesce(public.operator_company(), company_id));

-- Al guardar una propiedad (de cualquier compañía) la categoría debe ser una de JCM
create or replace function public.save_property_form(p_id uuid, p_payload jsonb, p_amenities uuid[], p_utilities uuid[])
returns uuid language plpgsql set search_path to 'public' as $$
declare r public.properties; saved_id uuid; v_company uuid;
begin
  r := jsonb_populate_record(null::public.properties, p_payload);
  if p_id is null then
    v_company := coalesce(r.company_id, public.default_company());
    if v_company is null then raise exception 'Select the company that owns this property.'; end if;
  else
    select company_id into v_company from public.properties where id = p_id;
    if v_company is null then raise exception 'Property not found'; end if;
  end if;
  if r.category_id is not null and not exists (select 1 from public.property_categories where id = r.category_id and company_id = coalesce(public.operator_company(), v_company)) then
    raise exception 'Select one of the categories defined by JCM Realty Group.';
  end if;
  if p_id is null then
    insert into public.properties(company_id,category_id,slug,address,city,state,zip_code,unit_type,bathrooms,square_feet,virtual_tour_url,rent,deposit,available_date,lease_term_id,parking_type_id,parking_spot,cooling_system_id,heating_system_id,laundry_id,pet_friendly,max_pets,allow_cats,allow_small_dogs,small_dog_max_weight,allow_large_dogs,income_to_rent_ratio,allow_eviction_older_than_5_years,description,restrictions,internal_restrictions,status)
    values(v_company,r.category_id,r.slug,r.address,r.city,r.state,r.zip_code,r.unit_type,r.bathrooms,r.square_feet,r.virtual_tour_url,r.rent,r.deposit,r.available_date,r.lease_term_id,r.parking_type_id,r.parking_spot,r.cooling_system_id,r.heating_system_id,r.laundry_id,r.pet_friendly,r.max_pets,r.allow_cats,r.allow_small_dogs,r.small_dog_max_weight,r.allow_large_dogs,r.income_to_rent_ratio,r.allow_eviction_older_than_5_years,r.description,r.restrictions,r.internal_restrictions,r.status) returning id into saved_id;
  else
    update public.properties set category_id=r.category_id,slug=r.slug,address=r.address,city=r.city,state=r.state,zip_code=r.zip_code,unit_type=r.unit_type,bathrooms=r.bathrooms,square_feet=r.square_feet,virtual_tour_url=r.virtual_tour_url,rent=r.rent,deposit=r.deposit,available_date=r.available_date,lease_term_id=r.lease_term_id,parking_type_id=r.parking_type_id,parking_spot=r.parking_spot,cooling_system_id=r.cooling_system_id,heating_system_id=r.heating_system_id,laundry_id=r.laundry_id,pet_friendly=r.pet_friendly,max_pets=r.max_pets,allow_cats=r.allow_cats,allow_small_dogs=r.allow_small_dogs,small_dog_max_weight=r.small_dog_max_weight,allow_large_dogs=r.allow_large_dogs,income_to_rent_ratio=r.income_to_rent_ratio,allow_eviction_older_than_5_years=r.allow_eviction_older_than_5_years,description=r.description,restrictions=r.restrictions,internal_restrictions=r.internal_restrictions,status=r.status,updated_at=now() where id=p_id returning id into saved_id;
    if saved_id is null then raise exception 'Property not found'; end if;
  end if;
  delete from public.property_amenities where property_id=saved_id;
  insert into public.property_amenities(property_id,option_id) select saved_id, value from (select distinct unnest(p_amenities) as value) x;
  delete from public.property_utilities where property_id=saved_id;
  insert into public.property_utilities(property_id,option_id) select saved_id, value from (select distinct unnest(p_utilities) as value) x;
  return saved_id;
end $$;

notify pgrst, 'reload schema';
select 'paso 20 listo' as resultado;
