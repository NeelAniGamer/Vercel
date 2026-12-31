-- Migration: 20261219_perf_indexes_and_rpc_fix.sql
-- Purpose:
--   1. Fix live HTTP 300 Multiple Choices on PostgREST RPC `/rpc/query_careers`
--      by dropping the superseded 11-argument overload.
--   2. Add pg_trgm GIN index for fast substring career search (eliminates seq scans).
--   3. Rewrite `query_careers` (12-arg) to scan `public.careers` ONCE using COUNT(*) OVER().
--   4. Add missing composite/partial covering indexes for leaderboards, QR analytics,
--      workspace lookups, and admin tables.
--   5. Remove `information_schema.tables` lookup from `upsert_wallet_balance` hot path.
--   6. Safe, idempotent, single transaction with bounded lock_timeout.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- 1. Enable trigram search acceleration if permitted
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;

-- 2. Drop ambiguous legacy 11-arg query_careers overload (fixes HTTP 300 Multiple Choices)
DROP FUNCTION IF EXISTS public.query_careers(
  text, text, text, text, text, text, text, text, text[], integer, integer
);

-- 3. Trigram & composite indexes for public.careers
DO $$
BEGIN
  IF to_regclass('public.careers') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_careers_search_text_trgm
      ON public.careers USING gin (search_text gin_trgm_ops);
    CREATE INDEX IF NOT EXISTS idx_careers_cat_sort_order
      ON public.careers (cat, sort_order);
    CREATE INDEX IF NOT EXISTS idx_careers_edu_code_sort_order
      ON public.careers (edu_code, sort_order);
    CREATE INDEX IF NOT EXISTS idx_careers_flagship_partial
      ON public.careers (sort_order) WHERE is_flagship = true;
    CREATE INDEX IF NOT EXISTS idx_careers_growth_partial
      ON public.careers (growth_pct DESC) WHERE growth_pct >= 10;
  END IF;
END $$;

-- 4. Covering & composite indexes for leaderboards, profiles, QR Studio, and admin views
DO $$
BEGIN
  IF to_regclass('public.game_progress') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_game_progress_user_score
      ON public.game_progress (user_id, total_score DESC, modules_completed DESC);
  END IF;

  IF to_regclass('public.certificates') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_certificates_user_nonnull
      ON public.certificates (user_id) WHERE user_id IS NOT NULL;
  END IF;

  IF to_regclass('public.badges') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_badges_user_badge
      ON public.badges (user_id, badge_id);
  END IF;

  IF to_regclass('public.user_profiles') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_user_profiles_leaderboard
      ON public.user_profiles (total_score DESC, modules_completed DESC, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_user_profiles_username_lower
      ON public.user_profiles (LOWER(username));
  END IF;

  IF to_regclass('public.qr_codes') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_qr_codes_user_updated_desc
      ON public.qr_codes (user_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_qr_codes_created_desc
      ON public.qr_codes (created_at DESC);
  END IF;

  IF to_regclass('public.qr_scans') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_qr_scans_short_code_scanned_desc
      ON public.qr_scans (short_code, scanned_at DESC);
  END IF;

  IF to_regclass('public.qr_events') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_qr_events_short_code_created_desc
      ON public.qr_events (short_code, created_at DESC);
  END IF;

  IF to_regclass('public.qr_workspaces') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_qr_workspaces_owner_created_desc
      ON public.qr_workspaces (owner_id, created_at DESC);
  END IF;

  IF to_regclass('public.feedback') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_feedback_created_desc
      ON public.feedback (created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_feedback_status_created_desc
      ON public.feedback (status, created_at DESC);
  END IF;
END $$;

-- 5. Single-scan `query_careers` (12-arg) using COUNT(*) OVER() instead of double scanning
CREATE OR REPLACE FUNCTION public.query_careers(
  p_mode text default 'all',
  p_cat text default 'all',
  p_stream text default 'all',
  p_edu text default 'all',
  p_degree text default 'all',
  p_interest text default 'all',
  p_search text default '',
  p_sort text default 'match',
  p_ids text[] default null,
  p_page integer default 1,
  p_page_size integer default 24,
  p_region_scope text default 'default'
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_page_size int := least(greatest(coalesce(p_page_size, 24), 1), 100);
  v_req_page int := greatest(coalesce(p_page, 1), 1);
  v_offset int := (v_req_page - 1) * v_page_size;
  v_q text := lower(btrim(coalesce(p_search, '')));
  v_q_like text;
  v_mode text := coalesce(nullif(p_mode, ''), 'all');
  v_cat text := coalesce(nullif(p_cat, ''), 'all');
  v_stream text := coalesce(nullif(p_stream, ''), 'all');
  v_edu text := coalesce(nullif(p_edu, ''), 'all');
  v_degree text := coalesce(nullif(p_degree, ''), 'all');
  v_interest text := coalesce(nullif(p_interest, ''), 'all');
  v_region text := coalesce(nullif(p_region_scope, ''), 'default');
  v_total int := 0;
  v_total_pages int := 1;
  v_items jsonb := '[]'::jsonb;
BEGIN
  IF v_q <> '' THEN
    v_q_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  ELSE
    v_q_like := null;
  END IF;

  WITH filtered AS (
    SELECT
      c.*,
      count(*) OVER()::int AS _total_count
    FROM public.careers c
    WHERE
      (v_mode = 'all'
        OR (v_mode = 'flagship' AND c.is_flagship)
        OR (v_mode IN ('growth', 'fast') AND coalesce(c.growth_pct, 0) >= 10)
        OR (v_mode = 'ai' AND (coalesce(c.ai_score, 100) <= 39 OR c.ai_tag IN ('protected', 'people')))
        OR (v_mode IN ('high_earning', 'pay') AND coalesce(c.salary_max, c.salary_max_k, 0) >= 150)
        OR (v_mode = 'shortlist' AND c.id = any(coalesce(p_ids, '{}'::text[]))))
      AND (v_cat = 'all' OR c.cat = v_cat)
      AND (v_stream = 'all'
        OR c.stream_code = v_stream
        OR (v_stream = 'pcm' AND (c.stream_code = 'pcm' OR lower(c.stream) LIKE '%pcm%' OR lower(c.stream) LIKE '%math%'))
        OR (v_stream = 'pcb' AND (c.stream_code = 'pcb' OR lower(c.stream) LIKE '%pcb%' OR lower(c.stream) LIKE '%bio%'))
        OR (v_stream IN ('commerce', 'commerce-math') AND (c.stream_code IN ('commerce-math', 'any') OR lower(c.stream) LIKE '%commerce%' OR lower(c.stream) LIKE '%math%' OR lower(c.stream) LIKE '%any%'))
        OR (v_stream = 'arts' AND (c.stream_code IN ('arts', 'any') OR lower(c.stream) LIKE '%arts%' OR lower(c.stream) LIKE '%humanities%' OR lower(c.stream) LIKE '%any%'))
        OR (v_stream = 'any' AND (c.stream_code = 'any' OR lower(c.stream) LIKE '%any%')))
      AND (v_edu = 'all' OR c.edu = v_edu OR c.edu_code = v_edu)
      AND (v_degree = 'all' OR v_degree = any(c.degrees))
      AND (v_interest = 'all' OR v_interest = any(c.interests))
      AND (v_region = 'default'
        OR (v_region IN ('in', 'in_only') AND 'in' = any(c.regions))
        OR (v_region IN ('us', 'us_only') AND 'us' = any(c.regions))
        OR (v_region IN ('uk', 'uk_only') AND 'uk' = any(c.regions))
        OR (v_region IN ('ae', 'me_only') AND 'ae' = any(c.regions)))
      AND (v_q_like IS NULL
        OR c.search_text LIKE v_q_like ESCAPE '\'
        OR exists (SELECT 1 FROM unnest(c.roles_list) r WHERE lower(r) LIKE v_q_like ESCAPE '\'))
  ),
  paged AS (
    SELECT *
    FROM filtered c
    ORDER BY
      CASE WHEN p_sort = 'alpha' THEN lower(c.title) END ASC NULLS LAST,
      CASE WHEN p_sort = 'salary' THEN coalesce(c.salary_max, c.salary_min, c.salary_min_k::numeric) END DESC NULLS LAST,
      CASE WHEN p_sort = 'growth' THEN c.growth_pct END DESC NULLS LAST,
      c.sort_order ASC
    OFFSET v_offset
    LIMIT v_page_size
  )
  SELECT
    coalesce((SELECT _total_count FROM filtered LIMIT 1), 0),
    coalesce(jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'cat', c.cat,
        'catName', c.cat_name,
        'icon', c.icon,
        'title', c.title,
        'tagline', c.tagline,
        'stream', c.stream,
        'stream_code', c.stream_code,
        'salary', coalesce(c.salary_display, c.salary),
        'salary_min', c.salary_min,
        'salary_max', c.salary_max,
        'salary_display', coalesce(c.salary_display, c.salary),
        'pay_by_region', c.pay_by_region,
        'growth', c.growth,
        'growth_pct', c.growth_pct,
        'growth_label', c.growth_label,
        'demand', c.demand,
        'demand_tier', c.demand_tier,
        'aiTag', c.ai_tag,
        'ai_score', c.ai_score,
        'ai_label', c.ai_label,
        'edu', c.edu,
        'edu_code', c.edu_code,
        'regions', to_jsonb(c.regions),
        'compact', c.compact,
        'matchedAlias', CASE
          WHEN v_q_like IS NOT NULL
            AND NOT (
              lower(c.title) LIKE v_q_like ESCAPE '\'
              OR lower(c.description) LIKE v_q_like ESCAPE '\'
              OR lower(c.overview) LIKE v_q_like ESCAPE '\'
              OR lower(coalesce(c.education->>'entranceExams', '')) LIKE v_q_like ESCAPE '\'
              OR exists (
                SELECT 1 FROM unnest(c.skills_list) hs
                WHERE lower(hs) LIKE v_q_like ESCAPE '\'
              )
            )
          THEN (
            SELECT a FROM unnest(c.aka || c.roles_list) a
            WHERE lower(a) LIKE v_q_like ESCAPE '\'
            LIMIT 1
          )
          ELSE NULL
        END
      )
    ), '[]'::jsonb)
  INTO v_total, v_items
  FROM paged c;

  v_total_pages := greatest(1, ceil(v_total::numeric / v_page_size)::int);

  -- If requested page exceeded total_pages on a non-empty result, clamp once and return last page
  IF v_total > 0 AND v_req_page > v_total_pages THEN
    RETURN public.query_careers(
      p_mode, p_cat, p_stream, p_edu, p_degree, p_interest,
      p_search, p_sort, p_ids, v_total_pages, v_page_size, p_region_scope
    );
  END IF;

  RETURN jsonb_build_object(
    'total', v_total,
    'page', least(v_req_page, v_total_pages),
    'page_size', v_page_size,
    'total_pages', v_total_pages,
    'items', v_items
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.query_careers(text, text, text, text, text, text, text, text, text[], integer, integer, text) TO anon, authenticated;

-- 6. Remove information_schema.tables check from upsert_wallet_balance hot path
CREATE OR REPLACE FUNCTION public.upsert_wallet_balance(
  p_user_id UUID,
  p_amount BIGINT,
  p_type TEXT,
  p_source TEXT,
  p_level_id INT DEFAULT NULL
) RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  caller_id UUID := auth.uid();
  current_balance BIGINT;
  new_balance BIGINT;
  safe_amount BIGINT := ABS(COALESCE(p_amount, 0));
BEGIN
  IF caller_id IS NULL OR caller_id <> p_user_id THEN
    RAISE EXCEPTION 'Unauthorized wallet operation' USING ERRCODE = '42501';
  END IF;

  SELECT balance INTO current_balance FROM public.wallets WHERE user_id = p_user_id FOR UPDATE;
  IF current_balance IS NULL THEN
    current_balance := 50000;
    INSERT INTO public.wallets (user_id, balance, updated_at)
    VALUES (p_user_id, current_balance, NOW())
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  IF p_type = 'earn' THEN
    new_balance := current_balance + safe_amount;
  ELSIF p_type = 'deduct' THEN
    new_balance := GREATEST(0, current_balance - safe_amount);
  ELSE
    RAISE EXCEPTION 'Invalid wallet transaction type: %', p_type USING ERRCODE = '22023';
  END IF;

  UPDATE public.wallets
  SET balance = new_balance, updated_at = NOW()
  WHERE user_id = p_user_id;

  IF to_regclass('public.wallet_transactions') IS NOT NULL THEN
    INSERT INTO public.wallet_transactions (user_id, amount, type, source, balance_after, level_id)
    VALUES (p_user_id, safe_amount, p_type, COALESCE(NULLIF(p_source, ''), 'game_event'), new_balance, p_level_id);
  END IF;

  RETURN new_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_wallet_balance(UUID, BIGINT, TEXT, TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_wallet_balance(UUID, BIGINT, TEXT, TEXT, INT) TO authenticated;

COMMIT;
