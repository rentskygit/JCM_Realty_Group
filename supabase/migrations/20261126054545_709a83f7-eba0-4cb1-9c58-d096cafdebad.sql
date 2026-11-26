CREATE OR REPLACE FUNCTION public.validate_property_image_count() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.property_id=OLD.property_id THEN RETURN NEW; END IF;
 PERFORM 1 FROM public.properties WHERE id=NEW.property_id FOR UPDATE;
 IF (SELECT count(*) FROM public.property_images WHERE property_id=NEW.property_id) >= 25 THEN RAISE EXCEPTION 'Max 25 images total'; END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER property_image_count_limit BEFORE INSERT OR UPDATE OF property_id ON public.property_images FOR EACH ROW EXECUTE FUNCTION public.validate_property_image_count();

CREATE OR REPLACE FUNCTION public.apply_property_images(p_property_id uuid,p_delete_ids uuid[],p_paths text[]) RETURNS text[] LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE removed_paths text[]; next_order integer; first_id uuid; item text;
BEGIN
 PERFORM 1 FROM public.properties WHERE id=p_property_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Property not found'; END IF;
 IF cardinality(p_delete_ids)>25 OR cardinality(p_paths)>25 THEN RAISE EXCEPTION 'Max 25 images total'; END IF;
 IF EXISTS (SELECT 1 FROM unnest(p_delete_ids) d WHERE NOT EXISTS (SELECT 1 FROM public.property_images i WHERE i.id=d AND i.property_id=p_property_id)) THEN RAISE EXCEPTION 'Photos changed. Reload the form'; END IF;
 IF (SELECT count(*) FROM public.property_images WHERE property_id=p_property_id AND NOT(id=ANY(p_delete_ids))) + cardinality(p_paths) >25 THEN RAISE EXCEPTION 'Max 25 images total'; END IF;
 FOREACH item IN ARRAY p_paths LOOP
  IF item !~ ('^'||p_property_id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif)$') THEN RAISE EXCEPTION 'Invalid image path'; END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='property-media' AND name=item AND (metadata->>'size')::bigint BETWEEN 1 AND 5242880 AND metadata->>'mimetype' IN ('image/jpeg','image/png','image/webp','image/gif')) THEN RAISE EXCEPTION 'Invalid uploaded image'; END IF;
 END LOOP;
 SELECT coalesce(array_agg(image_path),'{}'::text[]) INTO removed_paths FROM public.property_images WHERE property_id=p_property_id AND id=ANY(p_delete_ids);
 DELETE FROM public.property_images WHERE property_id=p_property_id AND id=ANY(p_delete_ids);
 SELECT coalesce(max(sort_order),-1)+1 INTO next_order FROM public.property_images WHERE property_id=p_property_id;
 FOREACH item IN ARRAY p_paths LOOP
  INSERT INTO public.property_images(property_id,image_path,is_primary,sort_order) VALUES(p_property_id,item,false,next_order);
  next_order := next_order+1;
 END LOOP;
 IF NOT EXISTS(SELECT 1 FROM public.property_images WHERE property_id=p_property_id AND is_primary IS TRUE) THEN
  SELECT id INTO first_id FROM public.property_images WHERE property_id=p_property_id ORDER BY sort_order NULLS LAST,created_at,id LIMIT 1;
  UPDATE public.property_images SET is_primary=true WHERE id=first_id;
 END IF;
 RETURN removed_paths;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_property_images(uuid,uuid[],text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apply_property_images(uuid,uuid[],text[]) TO service_role;
REVOKE ALL ON FUNCTION public.validate_property_image_count() FROM PUBLIC,anon,authenticated;