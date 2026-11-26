CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, role text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id, role));
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY roles_read_own ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);
INSERT INTO public.user_roles(user_id, role) SELECT id, role FROM public.profiles ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION public.is_admin(_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role = 'admin') $$;
CREATE OR REPLACE FUNCTION public.is_staff(_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role IN ('admin','adviser')) $$;
REVOKE ALL ON FUNCTION public.is_admin(uuid), public.is_staff(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid), public.is_staff(uuid) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 INSERT INTO public.profiles (id,name,email,phone,role) VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'name',NEW.email), NEW.email,NEW.raw_user_meta_data->>'phone','client');
 INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id,'client');
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.validate_profile_details() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN
 IF length(NEW.name) > 100 OR length(NEW.phone) > 32 THEN RAISE EXCEPTION 'Profile details exceed allowed length'; END IF;
 NEW.updated_at = now(); RETURN NEW;
END $$;
CREATE TRIGGER validate_profile_details BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.validate_profile_details();
CREATE OR REPLACE FUNCTION public.touch_role_timestamp() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
CREATE TRIGGER touch_role_timestamp BEFORE UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.touch_role_timestamp();