CREATE OR REPLACE FUNCTION public.is_admin(_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT (_uid = auth.uid() OR auth.role() = 'service_role') AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role IN ('admin','super_admin'));
$$;
CREATE OR REPLACE FUNCTION public.is_staff(_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT (_uid = auth.uid() OR auth.role() = 'service_role') AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role IN ('admin','adviser'));
$$;
CREATE OR REPLACE FUNCTION public.is_staff() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT public.is_staff(auth.uid()); $$;

ALTER POLICY categories_read_all ON public.property_categories TO anon, authenticated USING (
 is_active IS TRUE OR EXISTS (SELECT 1 FROM public.properties p WHERE p.category_id=property_categories.id AND p.status='active')
);
ALTER POLICY options_read_all ON public.property_options TO anon, authenticated USING (
 is_active IS TRUE OR EXISTS (SELECT 1 FROM public.properties p WHERE p.status='active' AND property_options.id IN (p.lease_term_id,p.parking_type_id,p.cooling_system_id,p.heating_system_id,p.laundry_id))
 OR EXISTS (SELECT 1 FROM public.property_amenities a JOIN public.properties p ON p.id=a.property_id WHERE a.option_id=property_options.id AND p.status='active')
 OR EXISTS (SELECT 1 FROM public.property_utilities u JOIN public.properties p ON p.id=u.property_id WHERE u.option_id=property_options.id AND p.status='active')
);
ALTER POLICY images_read_all ON public.property_images TO anon, authenticated USING (EXISTS (SELECT 1 FROM public.properties p WHERE p.id=property_images.property_id AND p.status='active'));
ALTER POLICY videos_read_all ON public.property_videos TO anon, authenticated USING (EXISTS (SELECT 1 FROM public.properties p WHERE p.id=property_videos.property_id AND p.status='active'));
ALTER POLICY amenities_read_all ON public.property_amenities TO anon, authenticated USING (EXISTS (SELECT 1 FROM public.properties p WHERE p.id=property_amenities.property_id AND p.status='active'));
ALTER POLICY utilities_read_all ON public.property_utilities TO anon, authenticated USING (EXISTS (SELECT 1 FROM public.properties p WHERE p.id=property_utilities.property_id AND p.status='active'));
ALTER POLICY views_insert_all ON public.property_views TO anon, authenticated WITH CHECK (
 user_id IS NOT DISTINCT FROM auth.uid() AND EXISTS (SELECT 1 FROM public.properties p WHERE p.id=property_views.property_id AND p.status='active')
);

DROP POLICY "Public read property media" ON storage.objects;
DROP POLICY "property-media-policy luhpm4_0" ON storage.objects;
CREATE POLICY "Admin read property media" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='property-media' AND public.is_admin(auth.uid()));