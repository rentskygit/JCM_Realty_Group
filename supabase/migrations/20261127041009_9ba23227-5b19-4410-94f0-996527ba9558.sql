GRANT SELECT, INSERT, UPDATE ON public.qualifications TO authenticated;
GRANT ALL ON public.qualifications TO service_role;
CREATE FUNCTION public.save_staff_qualification(p_actor uuid, p_id uuid, p_user_id uuid, p_data jsonb, p_confirm_overwrite boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v_id uuid; v_other uuid;
BEGIN
  IF NOT public.has_module(p_actor, 'qualifications') THEN RAISE EXCEPTION 'Access denied'; END IF;
  IF jsonb_typeof(p_data) <> 'object' OR octet_length(p_data::text) > 65536 THEN RAISE EXCEPTION 'Invalid qualification data'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('qualification_assignment'));
  IF p_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.qualifications WHERE id = p_id FOR UPDATE) THEN RAISE EXCEPTION 'Qualification not found'; END IF;
  IF p_user_id IS NOT NULL THEN
    IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=p_user_id AND role='client') THEN RAISE EXCEPTION 'The selected user must have the Client role.'; END IF;
    SELECT id INTO v_other FROM public.qualifications WHERE user_id=p_user_id AND (p_id IS NULL OR id<>p_id) FOR UPDATE;
    IF v_other IS NOT NULL THEN
      IF p_id IS NULL THEN RAISE EXCEPTION 'This user already has a qualification. Edit the existing qualification.'; END IF;
      IF NOT p_confirm_overwrite THEN RAISE EXCEPTION 'This user already has a qualification. Confirm overwrite before submitting.'; END IF;
      DELETE FROM public.qualifications WHERE id=v_other;
    END IF;
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.qualifications(user_id,data,last_edited_by) VALUES(p_user_id,p_data,p_actor) RETURNING id INTO v_id;
  ELSE
    UPDATE public.qualifications SET user_id=p_user_id,data=p_data,last_edited_by=p_actor WHERE id=p_id RETURNING id INTO v_id;
  END IF;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.save_staff_qualification(uuid,uuid,uuid,jsonb,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_staff_qualification(uuid,uuid,uuid,jsonb,boolean) TO service_role;