-- Migration: 20261220_harden_wallets_certificates_and_seed_rpcs.sql
-- Live findings (2026-12-20 audit of advancedlogiclabs.dpdns.org / Supabase project):
--   1. public.wallets was world-readable ("Allow read wallets" USING (true), anon SELECT grant).
--   2. public.wallets was client-writable (anon/authenticated INSERT+UPDATE grants and own-row
--      policies), so a signed-in user could set their own balance to any value.
--   3. public.admin_seed_career / admin_seed_careers were SECURITY DEFINER and executable by anon,
--      allowing anyone to write rows into public.careers.
--   4. public.certificates was publicly readable and anon held INSERT/UPDATE table grants.
--   5. authenticated could UPDATE privileged user_profiles columns (role, student_id, profile_views)
--      and the profiles.email column.
--
-- wallet earning keeps working through public.upsert_wallet_balance, now caller-checked and bounded.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ---------------------------------------------------------------------------
-- 1. wallets: own-row read only, no client writes
-- ---------------------------------------------------------------------------
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read wallets" ON public.wallets;
DROP POLICY IF EXISTS "wallets_insert_own" ON public.wallets;
DROP POLICY IF EXISTS "wallets_update_own" ON public.wallets;
DROP POLICY IF EXISTS "wallets_select_own" ON public.wallets;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.wallets FROM PUBLIC, anon, authenticated;
REVOKE SELECT ON public.wallets FROM anon;
GRANT SELECT ON public.wallets TO authenticated;

CREATE POLICY "wallets_select_own" ON public.wallets
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 2. upsert_wallet_balance: caller must own the wallet, inputs are bounded
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.upsert_wallet_balance(
  p_user_id uuid,
  p_amount bigint,
  p_type text,
  p_source text,
  p_level_id integer
) RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := COALESCE(auth.role(), '');
  v_current bigint;
  v_new bigint;
BEGIN
  IF v_role <> 'service_role' AND (v_uid IS NULL OR v_uid <> p_user_id) THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 100000 THEN
    RAISE EXCEPTION 'invalid amount';
  END IF;
  IF p_type NOT IN ('earn', 'deduct') THEN
    RAISE EXCEPTION 'invalid type';
  END IF;

  SELECT balance INTO v_current FROM public.wallets WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    v_current := 50000;
    INSERT INTO public.wallets (user_id, balance) VALUES (p_user_id, v_current);
  END IF;

  IF p_type = 'earn' THEN
    v_new := v_current + p_amount;
  ELSE
    v_new := GREATEST(0, v_current - p_amount);
  END IF;

  UPDATE public.wallets SET balance = v_new, updated_at = now() WHERE user_id = p_user_id;

  INSERT INTO public.wallet_transactions (user_id, amount, type, source, balance_after, level_id)
  VALUES (p_user_id, p_amount, p_type, LEFT(COALESCE(p_source, 'game_event'), 120), v_new, p_level_id);

  RETURN v_new;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_wallet_balance(uuid, bigint, text, text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_wallet_balance(uuid, bigint, text, text, integer)
  TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. career seed RPCs: server-only + fixed search_path
-- ---------------------------------------------------------------------------
ALTER FUNCTION public.admin_seed_career(jsonb) SET search_path = public, pg_temp;
ALTER FUNCTION public.admin_seed_careers(jsonb) SET search_path = public, pg_temp;
REVOKE ALL ON FUNCTION public.admin_seed_career(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_seed_careers(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_seed_career(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_seed_careers(jsonb) TO service_role;

-- ---------------------------------------------------------------------------
-- 4. certificates: no public read, no anon grants (verification stays on the RPC)
-- ---------------------------------------------------------------------------
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Certificates are publicly readable" ON public.certificates;
DROP POLICY IF EXISTS "certificates_select_own" ON public.certificates;

REVOKE ALL ON public.certificates FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.certificates TO authenticated;

CREATE POLICY "certificates_select_own" ON public.certificates
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 5. privileged profile columns are handled in
--    20261220_restrict_privileged_profile_columns.sql (table-level grants must
--    be revoked before column grants can be narrowed).
-- ---------------------------------------------------------------------------

COMMIT;
