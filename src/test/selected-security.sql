-- Read-only database definition regression checks; a failed rule divides by zero.
-- These do not create users, mint sessions, or alter existing records.
SELECT target.signature,
  1 / ((position('_uid = auth.uid()' in pg_get_functiondef(target.signature::regprocedure)) > 0)::int) AS role_lookup_checks_caller,
  1 / ((position('FROM public.user_roles' in pg_get_functiondef(target.signature::regprocedure)) > 0)::int) AS protected_roles_remain_authoritative
FROM unnest(ARRAY['public.is_admin(uuid)','public.is_staff(uuid)']) AS target(signature);
SELECT 1 / ((position('public.is_staff(auth.uid())' in pg_get_functiondef('public.is_staff()'::regprocedure)) > 0)::int) AS staff_wrapper_uses_same_protected_lookup;
SELECT target.tablename,
  1 / ((EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=target.tablename AND p.cmd='SELECT' AND p.qual LIKE '%active%'))::int) AS metadata_visibility_scoped
FROM unnest(ARRAY['property_categories','property_options','property_images','property_videos','property_amenities','property_utilities']) AS target(tablename);
SELECT
  1 / ((EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='property_views' AND policyname='views_insert_all' AND with_check LIKE '%user_id%auth.uid()%' AND with_check LIKE '%active%'))::int) AS views_bound_to_caller_and_active_listing,
  1 / ((NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname IN ('Public read property media','property-media-policy luhpm4_0')))::int) AS public_media_listing_removed,
  1 / ((EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Admin read property media' AND qual LIKE '%is_admin(auth.uid())%'))::int) AS administrator_media_listing_preserved,
  1 / ((EXISTS (SELECT 1 FROM storage.buckets WHERE id='property-media' AND public))::int) AS published_media_links_preserved;