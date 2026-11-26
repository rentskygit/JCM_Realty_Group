CREATE OR REPLACE FUNCTION public.is_admin(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = _uid AND role = 'admin')
$$;
CREATE OR REPLACE FUNCTION public.is_staff(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = _uid AND role IN ('admin','adviser'))
$$;
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_staff(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_staff(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS profiles_all_admin ON public.profiles;
DROP POLICY IF EXISTS profiles_select_admin ON public.profiles;
CREATE POLICY profiles_all_admin ON public.profiles FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS properties_read_active ON public.properties;
DROP POLICY IF EXISTS properties_write_admin ON public.properties;
CREATE POLICY properties_read_active ON public.properties FOR SELECT USING (status = 'active');
CREATE POLICY properties_read_admin ON public.properties FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY properties_write_admin ON public.properties FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS amenities_write_admin ON public.property_amenities;
CREATE POLICY amenities_write_admin ON public.property_amenities FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS categories_write_admin ON public.property_categories;
CREATE POLICY categories_write_admin ON public.property_categories FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS images_write_admin ON public.property_images;
CREATE POLICY images_write_admin ON public.property_images FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS options_write_admin ON public.property_options;
CREATE POLICY options_write_admin ON public.property_options FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS utilities_write_admin ON public.property_utilities;
CREATE POLICY utilities_write_admin ON public.property_utilities FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS videos_write_admin ON public.property_videos;
CREATE POLICY videos_write_admin ON public.property_videos FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS views_read_admin ON public.property_views;
CREATE POLICY views_read_admin ON public.property_views FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS apps_staff_all ON public.applications;
CREATE POLICY apps_staff_all ON public.applications FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));
DROP POLICY IF EXISTS qual_staff_all ON public.qualifications;
CREATE POLICY qual_staff_all ON public.qualifications FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));
DROP POLICY IF EXISTS qual_walkin_insert ON public.qualifications;
CREATE POLICY qual_walkin_insert ON public.qualifications FOR INSERT TO authenticated WITH CHECK (user_id IS NULL AND public.is_staff(auth.uid()));
DROP POLICY IF EXISTS showings_admin_all ON public.showings;
CREATE POLICY showings_admin_all ON public.showings FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

CREATE OR REPLACE FUNCTION public.protect_profile_privileges()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin(auth.uid()) AND (
     NEW.role IS DISTINCT FROM OLD.role OR NEW.is_super_admin IS DISTINCT FROM OLD.is_super_admin
     OR NEW.can_view_all_showings IS DISTINCT FROM OLD.can_view_all_showings) THEN
    RAISE EXCEPTION 'Not allowed to change account privileges';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS protect_profile_privileges ON public.profiles;
CREATE TRIGGER protect_profile_privileges BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileges();