-- Migration: 20261220_harden_audit_tables_and_input_bounds.sql
-- Findings from the 2026-12-20 red-team pass:
--   1. wallet_transactions had an ALL policy plus anon/authenticated INSERT/UPDATE/DELETE
--      grants, so a user could edit or delete their own audit trail. The wallet RPC is
--      SECURITY DEFINER and does not need client write access.
--   2. feedback accepted unbounded text from anon inserts (no CHECK constraints), which
--      allows storage exhaustion / oversized payloads.
--   3. search_logs accepted an unbounded search_query from anon inserts.
--   4. certificates still granted TRUNCATE/TRIGGER/REFERENCES to authenticated.

BEGIN;
SET LOCAL lock_timeout = '5s';

-- 1. wallet_transactions: read-own only, writes server-side
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own_transactions" ON public.wallet_transactions;
DROP POLICY IF EXISTS "wallet_transactions_select_own" ON public.wallet_transactions;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.wallet_transactions FROM PUBLIC, anon, authenticated;
REVOKE SELECT ON public.wallet_transactions FROM anon;
GRANT SELECT ON public.wallet_transactions TO authenticated;

CREATE POLICY "wallet_transactions_select_own" ON public.wallet_transactions
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 2. feedback: cap every free-text field (NOT VALID keeps existing rows intact)
ALTER TABLE public.feedback
  ADD CONSTRAINT feedback_message_len CHECK (char_length(message) <= 10000) NOT VALID,
  ADD CONSTRAINT feedback_email_len CHECK (email IS NULL OR char_length(email) <= 320) NOT VALID,
  ADD CONSTRAINT feedback_user_email_len CHECK (user_email IS NULL OR char_length(user_email) <= 320) NOT VALID,
  ADD CONSTRAINT feedback_user_agent_len CHECK (user_agent IS NULL OR char_length(user_agent) <= 1024) NOT VALID,
  ADD CONSTRAINT feedback_device_info_len CHECK (device_info IS NULL OR char_length(device_info) <= 1024) NOT VALID,
  ADD CONSTRAINT feedback_type_len CHECK (feedback_type IS NULL OR char_length(feedback_type) <= 64) NOT VALID,
  ADD CONSTRAINT feedback_category_len CHECK (category IS NULL OR char_length(category) <= 64) NOT VALID,
  ADD CONSTRAINT feedback_status_len CHECK (status IS NULL OR char_length(status) <= 64) NOT VALID;

-- 3. search_logs: cap the query text
ALTER TABLE public.search_logs
  ADD CONSTRAINT search_logs_query_len CHECK (char_length(search_query) <= 200) NOT VALID;

-- 4. certificates: drop residual table-level grants
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.certificates FROM PUBLIC, anon, authenticated;

COMMIT;
