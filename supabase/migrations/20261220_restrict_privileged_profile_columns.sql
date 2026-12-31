-- Migration: 20261220_restrict_privileged_profile_columns.sql
-- Column-level REVOKE cannot override an existing table-level grant, so
-- UPDATE/INSERT are revoked at table level and re-granted per safe column.
-- Privileged columns excluded: user_profiles.role / student_id / profile_views,
-- profiles.email.

BEGIN;
SET LOCAL lock_timeout = '5s';

DO $$
DECLARE cols text;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ') INTO cols
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'user_profiles'
    AND column_name NOT IN ('role', 'student_id', 'profile_views');
  REVOKE INSERT, UPDATE ON public.user_profiles FROM authenticated;
  EXECUTE format('GRANT INSERT (%s) ON public.user_profiles TO authenticated', cols);
  EXECUTE format('GRANT UPDATE (%s) ON public.user_profiles TO authenticated', cols);
END $$;

DO $$
DECLARE cols text;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ') INTO cols
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'profiles'
    AND column_name <> 'email';
  REVOKE UPDATE ON public.profiles FROM authenticated;
  EXECUTE format('GRANT UPDATE (%s) ON public.profiles TO authenticated', cols);
END $$;

COMMIT;
