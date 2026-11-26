CREATE OR REPLACE FUNCTION public.save_property_form(p_id uuid, p_payload jsonb, p_amenities uuid[], p_utilities uuid[]) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE r public.properties; saved_id uuid;
BEGIN
  r := jsonb_populate_record(NULL::public.properties, p_payload);
  IF p_id IS NULL THEN
    INSERT INTO public.properties(category_id,slug,address,city,state,zip_code,unit_type,bathrooms,square_feet,virtual_tour_url,rent,deposit,available_date,lease_term_id,parking_type_id,parking_spot,cooling_system_id,heating_system_id,laundry_id,pet_friendly,max_pets,allow_cats,allow_small_dogs,small_dog_max_weight,allow_large_dogs,income_to_rent_ratio,allow_eviction_older_than_5_years,description,restrictions,internal_restrictions,status)
    VALUES(r.category_id,r.slug,r.address,r.city,r.state,r.zip_code,r.unit_type,r.bathrooms,r.square_feet,r.virtual_tour_url,r.rent,r.deposit,r.available_date,r.lease_term_id,r.parking_type_id,r.parking_spot,r.cooling_system_id,r.heating_system_id,r.laundry_id,r.pet_friendly,r.max_pets,r.allow_cats,r.allow_small_dogs,r.small_dog_max_weight,r.allow_large_dogs,r.income_to_rent_ratio,r.allow_eviction_older_than_5_years,r.description,r.restrictions,r.internal_restrictions,r.status) RETURNING id INTO saved_id;
  ELSE
    UPDATE public.properties SET category_id=r.category_id,slug=r.slug,address=r.address,city=r.city,state=r.state,zip_code=r.zip_code,unit_type=r.unit_type,bathrooms=r.bathrooms,square_feet=r.square_feet,virtual_tour_url=r.virtual_tour_url,rent=r.rent,deposit=r.deposit,available_date=r.available_date,lease_term_id=r.lease_term_id,parking_type_id=r.parking_type_id,parking_spot=r.parking_spot,cooling_system_id=r.cooling_system_id,heating_system_id=r.heating_system_id,laundry_id=r.laundry_id,pet_friendly=r.pet_friendly,max_pets=r.max_pets,allow_cats=r.allow_cats,allow_small_dogs=r.allow_small_dogs,small_dog_max_weight=r.small_dog_max_weight,allow_large_dogs=r.allow_large_dogs,income_to_rent_ratio=r.income_to_rent_ratio,allow_eviction_older_than_5_years=r.allow_eviction_older_than_5_years,description=r.description,restrictions=r.restrictions,internal_restrictions=r.internal_restrictions,status=r.status,updated_at=now() WHERE id=p_id RETURNING id INTO saved_id;
    IF saved_id IS NULL THEN RAISE EXCEPTION 'Property not found'; END IF;
  END IF;
  DELETE FROM public.property_amenities WHERE property_id=saved_id;
  INSERT INTO public.property_amenities(property_id,option_id) SELECT saved_id, value FROM (SELECT DISTINCT unnest(p_amenities) AS value) x;
  DELETE FROM public.property_utilities WHERE property_id=saved_id;
  INSERT INTO public.property_utilities(property_id,option_id) SELECT saved_id, value FROM (SELECT DISTINCT unnest(p_utilities) AS value) x;
  RETURN saved_id;
END;
$$;
REVOKE ALL ON FUNCTION public.save_property_form(uuid,jsonb,uuid[],uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_property_form(uuid,jsonb,uuid[],uuid[]) TO service_role;