-- Upgrade public.careers to the structured FutureScape Career Database schema
-- while preserving existing RPC names and frontend compatibility.

alter table public.careers
  add column if not exists salary_min numeric,
  add column if not exists salary_max numeric,
  add column if not exists salary_display text,
  add column if not exists pay_by_region jsonb not null default '{}'::jsonb,
  add column if not exists growth_label text,
  add column if not exists demand_tier text not null default 'Steady',
  add column if not exists ai_score integer,
  add column if not exists ai_label text,
  add column if not exists regions text[] not null default '{global}',
  add column if not exists stream_code text not null default 'any',
  add column if not exists edu_code text not null default 'bachelors',
  add column if not exists bls_code text,
  add column if not exists exams jsonb not null default '[]'::jsonb,
  add column if not exists skills_list text[] not null default '{}',
  add column if not exists roles_list text[] not null default '{}',
  add column if not exists tools text[],
  add column if not exists match_streams text[] not null default '{}',
  add column if not exists match_degrees text[] not null default '{}',
  add column if not exists match_interests text[] not null default '{}',
  add column if not exists match_edu text[] not null default '{}',
  add column if not exists match_fields text[] not null default '{}';

alter table public.careers
  alter column growth_pct drop not null,
  alter column growth_pct drop default;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'careers_demand_tier_check' and conrelid = 'public.careers'::regclass
  ) then
    alter table public.careers
      add constraint careers_demand_tier_check
      check (demand_tier in ('High', 'Moderate', 'Steady'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'careers_ai_score_check' and conrelid = 'public.careers'::regclass
  ) then
    alter table public.careers
      add constraint careers_ai_score_check
      check (ai_score is null or (ai_score between 0 and 100));
  end if;
end $$;

-- Keep ai_label and salary sanity automatic on insert/update.
create or replace function public.set_career_derived()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.ai_score is not null then
    new.ai_label := case
      when new.ai_score >= 70 then 'High exposure'
      when new.ai_score >= 40 then 'Moderate exposure'
      else 'Low exposure'
    end;
  end if;

  if new.salary_min is not null and new.salary_max is not null
     and new.salary_min > new.salary_max then
    raise exception 'salary_min (%) > salary_max (%) for %', new.salary_min, new.salary_max, new.id;
  end if;

  return new;
end;
$$;

drop trigger if exists careers_derived on public.careers;
create trigger careers_derived
  before insert or update on public.careers
  for each row execute function public.set_career_derived();

-- Indexes for structured filtering, sorting, and search.
create index if not exists careers_stream_code_idx on public.careers (stream_code);
create index if not exists careers_edu_code_idx    on public.careers (edu_code);
create index if not exists careers_salary_max_idx  on public.careers (salary_max desc nulls last);
create index if not exists careers_salary_min_idx  on public.careers (salary_min desc nulls last);
create index if not exists careers_ai_score_idx    on public.careers (ai_score asc nulls last);
create index if not exists careers_regions_idx     on public.careers using gin (regions);
create index if not exists careers_roles_list_idx  on public.careers using gin (roles_list);
create index if not exists careers_skills_list_idx on public.careers using gin (skills_list);
create index if not exists careers_search_tsv_idx  on public.careers
  using gin (to_tsvector('english', title || ' ' || coalesce(overview, '')));

-- Update full JSON builder to expose structured fields alongside legacy keys.
create or replace function public.career_row_to_full_json(c public.careers)
returns jsonb
language sql
immutable
set search_path = public, pg_temp
as $$
  select
    jsonb_strip_nulls(
      jsonb_build_object(
        'id', c.id,
        'cat', c.cat,
        'catName', c.cat_name,
        'icon', c.icon,
        'title', c.title,
        'tagline', c.tagline,
        'desc', c.description,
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
        'aiImpact', c.ai_impact,
        'aiTag', c.ai_tag,
        'ai_score', c.ai_score,
        'ai_label', c.ai_label,
        'edu', c.edu,
        'edu_code', c.edu_code,
        'regions', to_jsonb(c.regions),
        'compact', case when c.compact then true else null end,
        'degrees', to_jsonb(c.degrees),
        'interests', to_jsonb(c.interests),
        'aka', to_jsonb(c.aka),
        'overview', c.overview,
        'education', c.education,
        'exams', c.exams,
        'roadmap', c.roadmap,
        'skills', c.skills,
        'skills_list', to_jsonb(c.skills_list),
        'roles', c.roles,
        'roles_list', to_jsonb(c.roles_list),
        'tools', case when c.tools is not null then to_jsonb(c.tools) else null end,
        'decisionFit', c.decision_fit,
        'reflectionQuestions', c.reflection_questions,
        'resources', c.resources,
        'bls', c.bls,
        'bls_code', c.bls_code,
        'url', c.bls_url,
        'growthYears', c.growth_years,
        'openings', c.openings,
        'medianPay', c.median_pay
      )
    ) || coalesce(c.extras, '{}'::jsonb);
$$;

-- Update facet counts to use structured columns.
create or replace function public.get_career_facets()
returns jsonb
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with totals as (
    select
      count(*)::int as total,
      count(*) filter (where is_flagship)::int as flagship,
      count(*) filter (where coalesce(growth_pct, 0) >= 10)::int as growth,
      count(*) filter (where coalesce(ai_score, 100) <= 39 or ai_tag in ('protected', 'people'))::int as ai,
      count(*) filter (where coalesce(salary_max, salary_max_k, 0) >= 150)::int as high_earning
    from public.careers
  ),
  doms as (
    select coalesce(jsonb_object_agg(cat, cnt), '{}'::jsonb) as data
    from (select cat, count(*)::int as cnt from public.careers group by cat) d
  ),
  degs as (
    select coalesce(jsonb_object_agg(deg, cnt), '{}'::jsonb) as data
    from (select unnest(degrees) as deg, count(*)::int as cnt from public.careers group by 1) g
  ),
  ints as (
    select coalesce(jsonb_object_agg(intr, cnt), '{}'::jsonb) as data
    from (select unnest(interests) as intr, count(*)::int as cnt from public.careers group by 1) i
  )
  select jsonb_build_object(
    'total', totals.total,
    'modes', jsonb_build_object(
      'all', totals.total,
      'flagship', totals.flagship,
      'growth', totals.growth,
      'ai', totals.ai,
      'high_earning', totals.high_earning
    ),
    'domains', doms.data,
    'degrees', degs.data,
    'interests', ints.data
  )
  from totals, doms, degs, ints;
$$;

-- Replace 11-arg query_careers with 12-arg version supporting p_region_scope and structured sorting.
drop function if exists public.query_careers(text, text, text, text, text, text, text, text, text[], integer, integer);

create or replace function public.query_careers(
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
returns jsonb
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
declare
  v_page_size int := least(greatest(coalesce(p_page_size, 24), 1), 100);
  v_q text := lower(btrim(coalesce(p_search, '')));
  v_q_like text;
  v_mode text := coalesce(nullif(p_mode, ''), 'all');
  v_cat text := coalesce(nullif(p_cat, ''), 'all');
  v_stream text := coalesce(nullif(p_stream, ''), 'all');
  v_edu text := coalesce(nullif(p_edu, ''), 'all');
  v_degree text := coalesce(nullif(p_degree, ''), 'all');
  v_interest text := coalesce(nullif(p_interest, ''), 'all');
  v_region text := coalesce(nullif(p_region_scope, ''), 'default');
  v_total int;
  v_total_pages int;
  v_page int;
  v_offset int;
  v_items jsonb;
begin
  if v_q <> '' then
    v_q_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  else
    v_q_like := null;
  end if;

  select count(*)::int into v_total
  from public.careers c
  where
    (v_mode = 'all'
      or (v_mode = 'flagship' and c.is_flagship)
      or (v_mode in ('growth', 'fast') and coalesce(c.growth_pct, 0) >= 10)
      or (v_mode = 'ai' and (coalesce(c.ai_score, 100) <= 39 or c.ai_tag in ('protected', 'people')))
      or (v_mode in ('high_earning', 'pay') and coalesce(c.salary_max, c.salary_max_k, 0) >= 150)
      or (v_mode = 'shortlist' and c.id = any(coalesce(p_ids, '{}'::text[]))))
    and (v_cat = 'all' or c.cat = v_cat)
    and (v_stream = 'all'
      or c.stream_code = v_stream
      or (v_stream = 'pcm' and (c.stream_code = 'pcm' or lower(c.stream) like '%pcm%' or lower(c.stream) like '%math%'))
      or (v_stream = 'pcb' and (c.stream_code = 'pcb' or lower(c.stream) like '%pcb%' or lower(c.stream) like '%bio%'))
      or (v_stream in ('commerce', 'commerce-math') and (c.stream_code in ('commerce-math', 'any') or lower(c.stream) like '%commerce%' or lower(c.stream) like '%math%' or lower(c.stream) like '%any%'))
      or (v_stream = 'arts' and (c.stream_code in ('arts', 'any') or lower(c.stream) like '%arts%' or lower(c.stream) like '%humanities%' or lower(c.stream) like '%any%'))
      or (v_stream = 'any' and (c.stream_code = 'any' or lower(c.stream) like '%any%')))
    and (v_edu = 'all' or c.edu = v_edu or c.edu_code = v_edu)
    and (v_degree = 'all' or v_degree = any(c.degrees))
    and (v_interest = 'all' or v_interest = any(c.interests))
    and (v_region = 'default'
      or (v_region in ('in', 'in_only') and 'in' = any(c.regions))
      or (v_region in ('us', 'us_only') and 'us' = any(c.regions))
      or (v_region in ('uk', 'uk_only') and 'uk' = any(c.regions))
      or (v_region in ('ae', 'me_only') and 'ae' = any(c.regions)))
    and (v_q_like is null
      or c.search_text like v_q_like escape '\'
      or exists (select 1 from unnest(c.roles_list) r where lower(r) like v_q_like escape '\'));

  v_total_pages := greatest(1, ceil(v_total::numeric / v_page_size)::int);
  v_page := least(greatest(coalesce(p_page, 1), 1), v_total_pages);
  v_offset := (v_page - 1) * v_page_size;

  select coalesce(jsonb_agg(row_json), '[]'::jsonb) into v_items
  from (
    select jsonb_build_object(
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
      'matchedAlias', case
        when v_q_like is not null
          and not (
            lower(c.title) like v_q_like escape '\'
            or lower(c.description) like v_q_like escape '\'
            or lower(c.overview) like v_q_like escape '\'
            or lower(coalesce(c.education->>'entranceExams', '')) like v_q_like escape '\'
            or exists (
              select 1 from unnest(c.skills_list) hs
              where lower(hs) like v_q_like escape '\'
            )
          )
        then (
          select a from unnest(c.aka || c.roles_list) a
          where lower(a) like v_q_like escape '\'
          limit 1
        )
        else null
      end
    ) as row_json
    from public.careers c
    where
      (v_mode = 'all'
        or (v_mode = 'flagship' and c.is_flagship)
        or (v_mode in ('growth', 'fast') and coalesce(c.growth_pct, 0) >= 10)
        or (v_mode = 'ai' and (coalesce(c.ai_score, 100) <= 39 or c.ai_tag in ('protected', 'people')))
        or (v_mode in ('high_earning', 'pay') and coalesce(c.salary_max, c.salary_max_k, 0) >= 150)
        or (v_mode = 'shortlist' and c.id = any(coalesce(p_ids, '{}'::text[]))))
      and (v_cat = 'all' or c.cat = v_cat)
      and (v_stream = 'all'
        or c.stream_code = v_stream
        or (v_stream = 'pcm' and (c.stream_code = 'pcm' or lower(c.stream) like '%pcm%' or lower(c.stream) like '%math%'))
        or (v_stream = 'pcb' and (c.stream_code = 'pcb' or lower(c.stream) like '%pcb%' or lower(c.stream) like '%bio%'))
        or (v_stream in ('commerce', 'commerce-math') and (c.stream_code in ('commerce-math', 'any') or lower(c.stream) like '%commerce%' or lower(c.stream) like '%math%' or lower(c.stream) like '%any%'))
        or (v_stream = 'arts' and (c.stream_code in ('arts', 'any') or lower(c.stream) like '%arts%' or lower(c.stream) like '%humanities%' or lower(c.stream) like '%any%'))
        or (v_stream = 'any' and (c.stream_code = 'any' or lower(c.stream) like '%any%')))
      and (v_edu = 'all' or c.edu = v_edu or c.edu_code = v_edu)
      and (v_degree = 'all' or v_degree = any(c.degrees))
      and (v_interest = 'all' or v_interest = any(c.interests))
      and (v_region = 'default'
        or (v_region in ('in', 'in_only') and 'in' = any(c.regions))
        or (v_region in ('us', 'us_only') and 'us' = any(c.regions))
        or (v_region in ('uk', 'uk_only') and 'uk' = any(c.regions))
        or (v_region in ('ae', 'me_only') and 'ae' = any(c.regions)))
      and (v_q_like is null
        or c.search_text like v_q_like escape '\'
        or exists (select 1 from unnest(c.roles_list) r where lower(r) like v_q_like escape '\'))
    order by
      case when p_sort = 'alpha' then lower(c.title) end asc nulls last,
      case when p_sort = 'salary' then coalesce(c.salary_max, c.salary_min, c.salary_min_k::numeric) end desc nulls last,
      case when p_sort = 'growth' then c.growth_pct end desc nulls last,
      c.sort_order asc
    offset v_offset
    limit v_page_size
  ) sub;

  return jsonb_build_object(
    'total', v_total,
    'page', v_page,
    'page_size', v_page_size,
    'total_pages', v_total_pages,
    'items', v_items
  );
end;
$$;

grant execute on function public.query_careers(text, text, text, text, text, text, text, text, text[], integer, integer, text) to anon, authenticated;
