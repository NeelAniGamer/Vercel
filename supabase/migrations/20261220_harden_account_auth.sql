-- Migration: 20261220_harden_account_auth.sql
-- Account-safety pass (2026-12-20):
--   1. verify_certificate_token was SECURITY INVOKER and stopped working for
--      anonymous visitors once certificates were locked down. It is now a
--      definer function returning only non-PII fields (user_id is NULL).
--   2. check_username_available was invoker and could not read user_profiles as anon.
--   3. PIN inputs were unbounded and had no minimum length before bcrypt hashing.
--   4. Login was rate-limited per IP only; a per-identifier bucket is added.
--   5. PIN hashes used pgcrypto's default bcrypt cost (6). New hashes use cost 12.

CREATE OR REPLACE FUNCTION public.verify_certificate_token(token uuid, slug text)
RETURNS TABLE(id uuid, user_id uuid, display_name text, modules_completed integer, total_modules integer, score integer, issued_at timestamp with time zone)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
    SELECT c.id, NULL::uuid, c.display_name, c.modules_completed, c.total_modules, c.score, c.issued_at
    FROM public.certificates c
    WHERE c.id = token;
$function$;
REVOKE ALL ON FUNCTION public.verify_certificate_token(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_certificate_token(uuid, text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.check_username_available(check_username text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT NOT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE LOWER(username) = LOWER(check_username)
  );
$function$;
REVOKE ALL ON FUNCTION public.check_username_available(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_username_available(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.register_account(
  p_username text, p_pin text, p_display_name text DEFAULT NULL::text, p_email text DEFAULT NULL::text,
  p_role text DEFAULT 'student'::text, p_vehicle text DEFAULT 'Car'::text, p_age integer DEFAULT 18,
  p_language text DEFAULT 'en'::text, p_student_id text DEFAULT NULL::text, p_appearance jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'public', 'private', 'extensions', 'pg_temp'
AS $function$
BEGIN
    IF p_pin IS NULL OR length(p_pin) < 6 OR length(p_pin) > 128 THEN
        RETURN jsonb_build_object('success', false, 'error', 'PIN must be between 6 and 128 characters');
    END IF;
    RETURN private.register_account(p_username, p_pin, p_display_name, p_email, p_role, p_vehicle, p_age, p_language, p_student_id, p_appearance);
END;
$function$;

CREATE OR REPLACE FUNCTION public.register_account(
  p_username text, p_pin text, p_display_name text DEFAULT NULL::text, p_email text DEFAULT NULL::text,
  p_role text DEFAULT 'student'::text, p_vehicle text DEFAULT 'Car'::text, p_age integer DEFAULT 18,
  p_language text DEFAULT 'en'::text, p_student_id text DEFAULT NULL::text, p_appearance jsonb DEFAULT '{}'::jsonb,
  p_is_minor boolean DEFAULT false, p_parent_email text DEFAULT NULL::text, p_parent_consent_token text DEFAULT NULL::text
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
BEGIN
    IF p_pin IS NULL OR length(p_pin) < 6 OR length(p_pin) > 128 THEN
        RETURN jsonb_build_object('success', false, 'error', 'PIN must be between 6 and 128 characters');
    END IF;
    RETURN private.register_account(p_username, p_pin, p_display_name, p_email, p_role, p_vehicle, p_age, p_language, p_student_id, p_appearance, p_is_minor, p_parent_email, p_parent_consent_token);
END;
$function$;

CREATE OR REPLACE FUNCTION public.authenticate_account(p_identifier text, p_pin text)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'public', 'private', 'extensions', 'pg_temp'
AS $function$
BEGIN
    IF p_pin IS NULL OR length(p_pin) < 1 OR length(p_pin) > 128 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid username, email, or PIN');
    END IF;
    IF NOT private.hit_rate_limit('auth_ident', lower(btrim(coalesce(p_identifier, ''))), 10, INTERVAL '15 minutes') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Too many login attempts. Please wait 15 minutes.');
    END IF;
    RETURN private.authenticate_account(p_identifier, p_pin);
END;
$function$;

-- Raise the bcrypt cost for new/changed PIN hashes (existing hashes are upgraded
-- on the next PIN change; a rehash-on-login step is recommended as a follow-up).
DO $patch$
DECLARE r record; d text; nd text;
BEGIN
  FOR r IN
    SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'private' AND p.proname = 'register_account'
  LOOP
    d := pg_get_functiondef(r.oid);
    nd := replace(d, 'gen_salt(''bf'')', 'gen_salt(''bf'', 12)');
    IF nd = d THEN RAISE EXCEPTION 'register_account: no gen_salt match'; END IF;
    EXECUTE nd;
  END LOOP;
END $patch$;
