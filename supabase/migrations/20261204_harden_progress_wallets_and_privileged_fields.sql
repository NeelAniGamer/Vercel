-- Migration: 20261204_harden_progress_wallets_and_privileged_fields.sql
-- Source: 2026-12-04 audit of `supabase/migrations` against pre-launch security checklist.
--
-- *** NOT APPLIED. *** This file is a PROPOSAL. Before `supabase db push`:
--   1. Apply ALL prior migrations to a CLEAN LOCAL DB: `npx supabase start`, `npx supabase db reset`.
--   2. Inspect live state:
--        SELECT schemaname,tablename,rowsecurity FROM pg_tables WHERE schemaname='public';        -- want rowsecurity=t everywhere
--        SELECT schemaname,tablename,policyname,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='public';
--   3. Confirm these tables exist in your live DB (some are patched here but not CREATE'd in-repo):
--      public.wallets, public.user_profiles, public.certificates, public.accounts.
--   4. Confirm NOTHING calls public.sync_account_progress from the browser/client. (In THIS repo it is not called.)
--   5. Run adversarial tests as two `authenticated` users A/B + anon; verify blocked UPDATE returns 0 rows; then push.
--
-- Safe by construction: DROP POLICY IF EXISTS, REVOKE (not grant), no data deletion, single transaction,
-- lock_timeout so it won't hang a busy DB. NOTE: re-granting revoked privileges is intentionally NOT done;
-- verify least-privilege grants afterward (Supabase default grants may need adjustment).
--
-- Known limitations (verify manually; NOT fully solvable without knowing all columns / app behavior):
--   * `user_profiles` privileged-column protection REVOKEs specific privileged names; enumerate `information_schema.columns`
--     to confirm no other privileged column remains writable, OR fully `REVOKE UPDATE ON user_profiles` + `GRANT UPDATE (...)`.
--   * `certificates` writes are made server-only; confirm no client inserts certificates (in this repo, none).
--   * Existing rows are untouched; policy/gRANT changes are not retroactive data fixes.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ---------------------------------------------------------------------------
-- 1. public.sync_account_progress  (CRITICAL)
--    Was: SECURITY DEFINER, GRANT EXECUTE TO anon, authenticated, service_role,
--         no ownership check, caller-supplied p_score/p_civic_score/p_wallet/p_badges/p_modules_completed,
--         writes accounts.total_score/civic_score/wallet_balance/badges,
--         user_profiles.total_score/civic_score/modules_completed/badges_count, and wallets.balance.
--    It is NOT called anywhere in this app. Lock it down to service_role (server-only).
--    Fully hardened reference recommended next (NOT applied here):
--      CREATE OR REPLACE FUNCTION public.sync_account_progress(...) ... SECURITY INVOKER
--        require auth.uid() = p_account_id; REMOVE p_wallet; don't accept caller score values;
--        SET search_path = public, pg_temp; REVOKE FROM PUBLIC; GRANT EXECUTE TO service_role;
--      ...or delete it entirely if unused.
REVOKE EXECUTE ON FUNCTION public.sync_account_progress(uuid, integer, integer, bigint, text[], integer)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_account_progress(uuid, integer, integer, bigint, text[], integer)
    TO service_role;

-- ---------------------------------------------------------------------------
-- 2. public.wallets  (CRITICAL)  -- balance must not be user-editable
DROP POLICY IF EXISTS "Allow read wallets" ON public.wallets;
DROP POLICY IF EXISTS "Allow insert wallets" ON public.wallets;
DROP POLICY IF EXISTS "Allow update wallets" ON public.wallets;
DROP POLICY IF EXISTS "wallets_insert_own" ON public.wallets;
DROP POLICY IF EXISTS "wallets_update_own" ON public.wallets;

ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;

-- Server-only mutation. Wallet changes should go through public.upsert_wallet_balance (SECURITY DEFINER, re-checks caller).
REVOKE INSERT, UPDATE, DELETE ON public.wallets FROM PUBLIC, anon, authenticated;
-- Keep own-row reads; re-assert after grant changes:
GRANT SELECT ON public.wallets TO authenticated;
DROP POLICY IF EXISTS "wallets_select_own" ON public.wallets;
CREATE POLICY "wallets_select_own" ON public.wallets FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
-- service_role bypasses RLS for server operations.

-- ---------------------------------------------------------------------------
-- 3. public.certificates  (CRITICAL)  -- certificates must not be forgeable
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow read certificates" ON public.certificates;
DROP POLICY IF EXISTS "Allow insert certificates" ON public.certificates;
DROP POLICY IF EXISTS "Allow update certificates" ON public.certificates;
DROP POLICY IF EXISTS "certificates_select_policy" ON public.certificates;
DROP POLICY IF EXISTS "certificates_insert_policy" ON public.certificates;
DROP POLICY IF EXISTS "certificates_update_policy" ON public.certificates;

-- Server-only inserts/updates. Keep a read path; verify the readable policy name in your DB before tightening.
REVOKE INSERT, UPDATE, DELETE ON public.certificates FROM PUBLIC, anon, authenticated;
-- Public verification uses public.verify_certificate_token (SECURITY DEFINER); keep RLS read minimal & non-PII.
-- If you previously had a read policy, re-create least-privilege, e.g.:
--   CREATE POLICY certificates_select_own ON public.certificates FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
--   CREATE POLICY certificates_select_public_verification ...   -- only non-PII verification columns; verify column set first.

-- ---------------------------------------------------------------------------
-- 4. public.user_profiles  (HIGH)  -- privileged fields must not be user-editable
DROP POLICY IF EXISTS "Allow read user_profiles" ON public.user_profiles;
DROP POLICY IF EXISTS "Allow insert user_profiles" ON public.user_profiles;
DROP POLICY IF EXISTS "Allow update user_profiles" ON public.user_profiles;
-- keep own-row policies created by 20260918_optimize / 20261127; ensure no permissive duplicates remain.

-- Block privileged columns on user-writable rows. (user_profiles_update_own WITH CHECK only checks row ownership.)
-- REVOKE on a non-existent column ERRORS, so only revoke columns that actually exist.
DO $$
DECLARE
    col text;
    privileged text[] := ARRAY[
        'role','total_score','civic_score','badges_count','modules_completed','wallet_balance',
        'subscription_status','is_admin','rate_limits','email_verified'
    ];
BEGIN
    FOREACH col IN ARRAY privileged LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'user_profiles' AND column_name = col
        ) THEN
            EXECUTE format('REVOKE UPDATE (%I) ON public.user_profiles FROM PUBLIC, anon, authenticated', col);
            EXECUTE format('REVOKE INSERT (%I) ON public.user_profiles FROM PUBLIC, anon, authenticated', col);
        END IF;
    END LOOP;
END $$;
-- Stronger alternative (apply manually after listing columns): REVOKE UPDATE ON user_profiles FROM authenticated; GRANT UPDATE (non-privileged cols...)...

-- Admin escalation guard (if `role` on user_profiles is what app reads, do NOT let users self-set it):
--   Keep `is_admin()` bound to public.accounts.role (NOT user_profiles.role), and make sure `role` is server-set.

-- ---------------------------------------------------------------------------
-- 5. public.accounts  -- re-assert lockdown (20260918) and email-verified admin
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.accounts FROM PUBLIC, anon, authenticated;
-- `is_admin()` currently trusts hardcoded admin emails + accounts.role WITHOUT email_verified. Recommended follow-up:
--   CREATE OR REPLACE FUNCTION public.is_admin() ... (SELECT ... (auth.jwt()->>'email_verified')='true' AND ...) ; SET search_path=public,pg_temp;
-- Verify "Enable email confirmations" in Supabase Auth dashboard. (Not applied here; requires reading current is_admin.)

COMMIT;

-- Post-apply verification (run manually):
--   SELECT schemaname,tablename,policyname,cmd,qual,with_check FROM pg_policies WHERE schemaname='public' AND (qual='true' OR with_check='true'); -- want no write rows
--   SELECT prosecdef,proname,proconfig FROM pg_proc WHERE proname='sync_account_progress'; -- prosecdef=f ok; revoked exec
--   SELECT has_function_privilege('anon','public.sync_account_progress(uuid,integer,integer,bigint,text[],integer)','EXECUTE'); -- want f
--   SELECT has_function_privilege('authenticated','public.sync_account_progress(uuid,integer,integer,bigint,text[],integer)','EXECUTE'); -- want f
