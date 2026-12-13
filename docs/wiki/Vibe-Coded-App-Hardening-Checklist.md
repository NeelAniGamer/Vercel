# Vibe-Coded App Hardening Checklist

Reusable pre-launch checklist distilled from BreakingBreach (@BreakingBreach) + other
YouTube creators (Chris Raroque, Matt Palmer, Supabase), then applied to **this repo**
(Class Of Learners, static site + Supabase backend).

**Legend for "Repo status":** `PASS` / `FAIL` / `PARTIAL` / `N-A` + short evidence.
Nothing here is legal advice. "Platform" = Supabase/Vercel dashboard setting not in code.
"Process" = team workflow, not verifiable from the repo.

> Audit date: 2026-12-04. Baseline checks on a clean tree:
> `npm run build` (production-check + seo-check + security-check) **pass**,
> `node scripts/audit-pages.js` **0 problems**, `npm audit --audit-level=high` **0**,
> `npm run typecheck` **pass**, `npx eslint . --quiet` **exit 0**,
> `npx vitest` RLS tests **not present** (see §8). No secrets found in tracked files.

---

## A. Performance — "31 ways to speed up" + rendering

### Loading & assets
- [ ] Skeleton loading screens — **PASS** (`col-skeleton.css`, `col-ui.js` `showSkeleton/hideSkeleton`). Caveat: auto-dismiss at `DOMContentLoaded`, not content-ready.
- [ ] Images WebP/AVIF — **PARTIAL** (WebP yes, no AVIF).
- [ ] Lazy-load images below fold (`loading=lazy`, `decoding=async`, `fetchpriority`) — **PARTIAL** (50/81 lazy; nav logos eager).
- [ ] `width`/`height` on every `<img>` to prevent CLS — **PARTIAL** (29/81 missing).
- [ ] Responsive `srcset`/`sizes` — **FAIL** (none).
- [ ] Self-host fonts; limit weights; `font-display`; preconnect/preload; no shift — **PARTIAL** (Google Fonts CDN, not self-hosted; `display=swap`, no metric overrides).
- [ ] Load third-party scripts after page load / `async`/`defer`, not render-blocking — **PARTIAL** (**FAIL**: `@tailwindcss/browser` render-blocking `Traffic/GamePage.html`; `three-bundle.js` 931 KB in `<head>` `Traffic/Driving.html`,`Traffic/Academy.html`; CDN `unpkg`, Supabase JS CDN, AdSense).
- [ ] Serve static files through a CDN — **PASS** (Vercel).
- [ ] Brotli/GZIP — **PASS** (Vercel default; nothing disables).
- [ ] Split JavaScript by page / code-split; no unused deps — **PARTIAL** (per-page scripts + esbuild `simulator-bundle.js`; **unused `career.js`,`animejs`,`motion`,`acorn`**; Traffic unminified, not built by root; Terra3D unbundled; `careers-data.js` 4.15 MB).
- [ ] Server-render / build-time render — **PARTIAL** (static, but `Career` grid, Traffic, Terra3D, `q`,`rpg` client-rendered; `dist/` rebuilt + committed).
### Caching & delivery
- [ ] Browser caching for static assets — **PASS** (`vercel.json`; assets 30d, CSS/JS 1d+SWR, HTML `max-age=0,must-revalidate`).
- [ ] HTML revalidate to discover new builds — **PASS**.
- [ ] Keep old JS for open tabs — **PARTIAL** (no `immutable`, no content hashes, short TTL; service worker SWR + network-first).
- [ ] Service worker caching + cache-busting (`?v=`) — **PASS** (`sw.js`, `CACHE_NAME`, `updateViaCache:'none'`, `ignoreSearch`, `?v`).
- [ ] Correct cache headers — **PASS**. Add `immutable` + content-hashed filenames (recommended).
### Interactivity (often N/A for a static site; check apps)
- [ ] Virtualize long lists — **PARTIAL** (Career paginated; long admin/sitemap lists not virtualized).
- [ ] Pagination — **PASS** (Career).
- [ ] Debounce search/autocomplete — **PASS** (Career 90 ms; `window.colDebounce` exists, unused).
- [ ] Run independent requests in parallel (`Promise.all`) — **PASS**.
- [ ] Prevent duplicate API calls — **PASS** (`inFlight`, caches). **Duplicate `<Analytics/>` on `GamePage.tsx`.**
- [ ] Timeouts for external calls — **PARTIAL** (Career `AbortSignal.timeout`, `AbortController`; app/3rd-party calls vary).
- [ ] Optimistic UI — **PARTIAL/N-A**.
- [ ] Prevent unnecessary re-renders — **PARTIAL** (React app ~10fps setState, no `memo`/`useMemo`).
- [ ] (Move slow tasks to background job queue; DB indexes; `SELECT` only needed columns; connection pooling; OpenTelemetry; place servers near DB; load balancing; streaming; Redis; API result pagination; fix N+1) — **N-A for static site; backend items to verify on Supabase.**
### Mobile + observability
- [ ] `mobile-perf.css`, touch, safe-area, reduced-motion — **PASS** (code). **No slow-network/CPU test.**
- [ ] Track real user speed (RUM) — **PASS** (`@vercel/speed-insights`, `@vercel/analytics`; Speed Insights on every page). Fix duplicate `<Analytics/>`.
- [ ] Test on slow phones/networks — **Process** (not in repo).

---

## B. Pre-launch legal + accessibility (35 points)

### Legal / privacy
- [ ] Privacy policy — **PASS** (`privacy.html`).
- [ ] Terms of service — **PASS** (`terms.html`). **Conflicts with MIT** (see §C/§OSS).
- [ ] Cookie banner — **PASS**. **But not functional** (see next).
- [ ] **Block trackers until users consent** — **FAIL** (nothing reads `col_cookie_consent`; **Google AdSense on ~all pages incl. privacy/terms/school**; Vercel Speed Insights on all; **CSP is Report-Only**; no Consent Mode v2 / TCF).
- [ ] Unsubscribe option in marketing emails — **N-A/FAIL** (no marketing email; not stated).
- [ ] Separate marketing consent — **FAIL**.
- [ ] Data retention limits — **PARTIAL** (account/feedback purge 24h; no per-type periods; no auto-expiry).
- [ ] Data access & deletion requests — **PARTIAL** (`feedback` "Grievance / Deletion" + email + 24h; no self-service delete/export; no `delete_account` RPC).
- [ ] DMCA registration / takedown agent — **FAIL**.
- [ ] Parental consent before collecting children's data — **FAIL** (student audience, `prof-age min=8`, `accounts.age`, grade; **ads on school pages**; no COPPA/DPDPA-Child clause).
- [ ] Record acceptance of terms — **PARTIAL** (`col_accepted_terms` local only; `download` accept-all; no server record; no signup acceptance).
- [ ] **Checkbox accepting privacy + terms** — **FAIL**.
- [ ] Business contact details — **PASS(partial)** (named officer + email; no phone/address; no `sameAs`/`contactPoint`).
- [ ] Refund policy — **FAIL** (free; no donation refund).
- [ ] Subscriptions easy to cancel — **N-A** (no subscription).
- [ ] Disclose auto-renewals — **N-A/FAIL** (donation plans external).
- [ ] Stop collecting unnecessary data — **PARTIAL** (local-first; **`col_user` persists email/name/picture 365d; full UA; QR scanner geo/ipHash; pre-checked diagnostics**).
- [ ] No hidden fees — **PARTIAL**. No `/pricing`. **Remove false "paid feature unlocked free"/zero-ads claims.**
- [ ] No fake countdown timers — **PASS** (game timers + real expiry only).
- [ ] No fake reviews — **FAIL** (**KoraQR Review Gate**; `qr-compare` hardcoded competitor ratings unverified).
- [ ] No unsupported claims — **FAIL** (see §Trust).
- [ ] No false SOC2 — **PASS** (self); SOC2/HIPAA only re competitors.
- [ ] Customer logos with permission — **FAIL** (**Mumbai Police / Sneh Asha / school logos + "Partnered/Sponsored/Authorized Joint Commissioner" + certificates in their name; no evidence**).
- [ ] Verify image/font/code licenses — **PARTIAL** (no registry/NOTICE; `Class.png`, planetary textures uncredited; Google Fonts OFL remote).
- [ ] Check open-source license obligations — **FAIL** (**MIT vs proprietary `terms`; `LICENSE`/`CREDITS` not shipped**).
- [ ] Data processing agreements (DPA) — **FAIL**. Platform+contract.
- [ ] Prevent unauthorized AI training on user data — **FAIL** (no clause; AI crawlers allowed; AdSense; Cereal→Gemini in separate app).
- [ ] Audit third-party SDKs/analytics/tracking — **PARTIAL** (inventory + `npm audit` + CodeQL/DevSkim/Dependabot; no SBOM/consent/license audit; CSP report-only).
- [ ] Subprocessors list — **PARTIAL** (Vercel/Supabase/AdSense listed; **+Vercel telemetry, GA4, GTM, Facebook, Google Fonts/CDNs, Pusher, BuyMeACoffee, jsdelivr/unpkg/cdnjs, Gemini**; no page/notification).
- [ ] Publish subprocessors list — **FAIL**.
- [ ] Block trackers until consent (dup of above) — **FAIL**.
- [ ] Realistic uptime commitments — **PARTIAL** (no status page/uptime %; static "All Systems Operational"; `SECURITY.md` SLA).
- [ ] Business contact details — **PASS(partial)**.
### Accessibility
- [ ] Fix color contrast — **PARTIAL** (main tokens pass AA; not element-audited; no automated test).
- [ ] Alt text — **PASS** (`Driving.html` cert logos missing `alt`; no build check).
- [ ] Keyboard navigation — **PASS** (focus, skip-link, roles, keyboard; not fully audited).
- [ ] Remove dark patterns — **FAIL** (Review Gate; pre-checked; accept-all; `col_admin_config`).
- [ ] Label AI-generated content — **PARTIAL/FAIL**.
- [ ] (Recommended) WCAG 2.2 AA + automated axe/pa11y in CI + conformance page — **not present**.

---

## C. Data-loss protection (20 points)

- [ ] Separate test + production databases — **Platform/Process** (not in repo).
- [ ] Clear production banner — **Process**.
- [ ] Restrict bulk deletes to authorized users — **PARTIAL** (see Supabase; `qr-api` single; `reset_qr_scans` scoped; but `wallets`/`certificates`/`user_profiles` policies).
- [ ] Separate credentials per environment — **Platform**.
- [ ] Cap records deleted per bulk action — **FAIL/PARTIAL** (no DB cap; `reset_qr_scans` scoped; bulk insert 500).
- [ ] Approval before destructive commands on production — **Process**.
- [ ] Deletion protection for databases — **Platform**.
- [ ] Delete permissions + limits enforced on server — **PARTIAL**.
- [ ] Show exactly how many records a bulk action affects — **Process**.
- [ ] Typed confirmation for high-impact deletes — **Process**.
- [ ] Trash folder / restore — **FAIL** (hard deletes; some `ON DELETE SET NULL/CASCADE`).
- [ ] Versioning for file storage — **PARTIAL** (`qr-media upsert:false`; storage versioning is Platform).
- [ ] Every migration tested on staging copy first — **Process**.
- [ ] Automatic backups of DB + uploaded files — **Platform**.
- [ ] Point-in-time recovery (PITR) — **Platform**.
- [ ] One backup production can't delete — **Platform**.
- [ ] Alert if backup fails or bulk deletion occurs — **Platform**.
- [ ] Log every deletion (who + when) — **PARTIAL** (`qr_api_keys.last_used_at`, `qr-api` audit `qr_events`, `record_qr_scan`; not universal).
- [ ] Test restore in separate environment + app works with restored data — **Process**.

---

## D. Safe deployments (29 points) — largely Process + verify

- [ ] Keep DB changes compatible old+new app versions (expand/contract) — **RISK** (destructive `DROP CONSTRAINT`, `DROP FUNCTION`+recreate, policy drops; signature changes `record_qr_scan` 8→10, `query_careers` 11→12; SECURITY DEFINER→INVOKER; `profiles_read_*`).
- [ ] Canary: small % first; keep previous release; test rollback; drain active requests; keep old JS; shared sessions; feature flags; load test; auto-halt; tested auto-rollback; start new before removing old; readiness before traffic; deploy exact build that passed tests; keep API requests working; keep queued jobs compatible — **Partial: feature `col_admin_config`, committed `dist`, single `outputDirectory`; rest Process/Platform.**
- [ ] Verify backups + test recovery before destructive migrations — **Process**.
- [ ] Migration on production-sized data; lock timeouts; single dedicated migration job; prevent overlapping deploys; staging==prod config separate secrets/DBs — **Process** (+ **no `lock_timeout`/`statement_timeout` in migrations**; inconsistent transactions).
- [ ] Commit lockfile; `npm ci` in CI — **PASS** (`package-lock.json`, `vercel.json installCommand npm ci`, `npm run security:*`).
- [ ] Validate required env vars before startup — **Partial** (Supabase key checks; `sync-careers` `!`, `qr-api` `?? ""`).
- [ ] Block releases on failing tests; restrict deploys to approved branches/tags; pause between stages; tag logs with release; smoke test after deploy — **Partial/Process** (postbuild `production-check && seo-check && security-check`; `npm test`; CI; Vercel).
- [ ] HTML revalidate; keep old JS; shared sessions — see Performance. (`STRICT-ORIGIN`, `HSTS`.)

---

## E. App security (27 points) + AI app (23) + Raroque/Palmer/Supabase (31)

### Application security
- [ ] Proper authentication — **PASS** (Supabase managed + PKCE; `register_account` hardened `private.*`, bcrypt; `authenticate_account` uniform error).
- [ ] Hide API keys — **PASS** (publishable anon only; service_role server-side env; `.env.local`+`*.db` ignored; nothing in `dist`). **Add `*.key`,`*.pem` to `.gitignore`.**
- [ ] Secure the database (RLS) — **PARTIAL/FAIL** (**see §Supabase; `sync_account_progress`, `wallets`, `certificates`, `user_profiles` findings**).
- [ ] Enforce HTTPS + HSTS — **PASS** (`vercel.json`; `upgrade-insecure-requests`). `local_server.js` http is dev-only.
- [ ] Hash passwords — **PASS** (bcrypt; managed auth; PBKDF2 for QR). Reset-link expiry = Platform.
- [ ] Validate forms server-side — **PARTIAL** (client + server checks; no comprehensive schema validation; **no input sanitization against XSS**).
- [ ] Protect against XSS — **PARTIAL/FAIL** (widespread `innerHTML`,`insertAdjacentHTML`,`document.write`,`dangerouslySetInnerHTML`,`eval`,`new Function`; no DOMPurify; **CSP-Report-Only**).
- [ ] Log + monitor suspicious activity — **PARTIAL** (`qr_events`,`qr-api` audit; Vercel telemetry; no security alerting).
- [ ] Lock down admin routes — **PASS** (`noindex`,`X-Robots`,`is_admin`,`accounts.role`,RLS). **`is_admin` hardcoded email + no `email_verified`.**
- [ ] Parameterized queries — **PASS** (`.eq`,`.match`,`.rpc`,SQL,`search_path`,`pg_temp`). No `exec_sql`.
- [ ] Check environment variables; no secrets committed — **PASS** + **add `*.key`/`*.pem` ignore**.
- [ ] Rate limiting — **FAIL** (none in edge functions / RPC; Supabase-managed auth limits = Platform).
- [ ] Restrict CORS — **FAIL** (`qr-api` `*`, `local_server` `*`, no allow-credentials; app origin not scoped). **Production `qr-api` is in scope.**
- [ ] Security headers — **PASS** + **convert CSP `Report-Only` → enforcing**; `Traffic/vercel.json` add CSP.
- [ ] Secure session cookies (HttpOnly/Secure/SameSite) — **PARTIAL** (`Secure`+`SameSite`, **no `HttpOnly`**, Supabase `persistSession:true` localStorage; `g_state` `Secure`).
- [ ] CSRF protection — **PARTIAL** (`form-action`,`SameSite`,PKCE,header auth; **no CSRF token**).
- [ ] Password reset links expire — **Platform** (Supabase; `ALLOWED_RETURN_AGE_MS` is return-URL age).
- [ ] Restrict file upload types + sizes; private storage — **PARTIAL** (`qr-media` 50MB, MIME list incl `image/svg+xml`, **public bucket + `svg`**, own-folder RLS; no `FOR UPDATE`; no malware scan).
- [ ] Verify prices/payments server-side — **N-A** (free; no payments; donations external).
- [ ] Disable production debug mode — **PASS**.
- [ ] Update vulnerable dependencies; remove unused — **PASS** (`npm audit` 0; no second CodeQL) + unused deps (`career.js`,`animejs`,`motion`,`acorn`,`supabase.js` not shipped).
- [ ] No exposed files; no secrets in git history — **PARTIAL** + **history scan with `gitleaks`/`trufflehog`.**
- [ ] Revoke/replace compromised keys — **Process**.
- [ ] Thorough security review + findings/fixes report — **this document**. **Apply §Migration.**
### Raroque
- [ ] **RLS on every table; never store privileged fields on user-editable tables** (`subscription_status`,`rate_limits`,`role`,`is_admin`,`verified`,`is_completed`,`balance`...) — **FAIL** (**see §Supabase**). 
- [ ] Server-side per-user + per-IP rate limits (even non-AI; prevents bill explosions) — **FAIL**.
- [ ] Sensitive calls + keys off frontend (Stripe/SendGrid/S3/LLM only server/Edge) — **PASS** (static; service_role server-only).
- [ ] **Hard budget caps + spend alerts + automated shutoff** (not alerts alone) — **FAIL** (not in repo; Platform).
- [ ] Adversarial review + pentesting; AI→Supabase/Firebase MCP; challenge AI code; adversarial checklists — **PASS** (this audit); **no RLS security tests**.
### Matt Palmer
- [ ] HTTPS everywhere; validate+sanitize; no sensitive data in browser/localStorage; CSRF; secrets server-only; managed auth+salted hash; server-side authorization every endpoint; authenticate APIs+restrict CORS; no SQLi; security headers; DDoS; deps updated; safe errors; secure cookies; restrict+validate uploads; rate limit — **mostly PARTIAL**, see specifics above. **No DDoS doc; CSP report-only.**
### Supabase
- [ ] Distinguish **anon/publishable** vs **service_role/secret** — **PASS** (anon in `config.json`; service_role `Deno.env` only).
- [ ] service_role + paid keys only in Edge Functions/backend — **PASS**.
- [ ] Secrets in `Deno.env.get(...)`/secret manager, never hardcoded — **PASS**. **Add `*.key`,`*.pem` ignore.**
- [ ] **RLS enabled on every public table** — **PARTIAL/FAIL** (`certificates` no `ENABLE`; many tables referenced but not created here; **verify live `pg_tables.rowsecurity`.**
- [ ] **Least-privilege policies; never `WITH CHECK(true)` on writes; no broad `USING(true)` writes** — **FAIL** (`Allow insert/update ... (true)` on `wallets`,`certificates`,`user_profiles`,`game_progress`,`badges`; `profiles_read_authenticated USING(true)`; `qr-media Public read`; see §Migration).
- [ ] **`SECURITY DEFINER` can't bypass; ownership re-check** — **FAIL** (`sync_account_progress`; also `verify_certificate_token` no `search_path`,`REVOKE`,`user_achievements` insertable; `is_admin`; `qr-api` uses service-role server-side; `20261127`).
- [ ] **No privileged fields on user-editable tables** — **FAIL** (`user_profiles.role`+score; `qr_workspace_members.role`; `qr_custom_domains.verified`; `wallets.balance`; `user_achievements.is_completed/verification_token`; `accounts` locked good).
- [ ] **Don't rely solely on Security Advisor** (misses logical policy bugs) — **this audit**.
- [ ] **Automated security tests** (Vitest) — **FAIL** (none; repo has Playwright smoke + `security-check` only).
- [ ] Run tests against **local `npx supabase start`**, never production — **n/a (no tests)**; no `supabase/config.toml`.
- [ ] Reset DB tables + `auth.users` in `beforeEach`; multi-user adversarial RLS tests (blocked UPDATE silent 0-row) — **FAIL**. See SQL template in §Supabase.

---

## F. AI-app hardening (23 points) — verdict for this repo

**No LLM inference in this app.** No `OPENAI/ANTHROPIC` key, no `api.openai.com/api.anthropic.com/generativelanguage`, no `@openai`/`@anthropic-ai` runtime, no `chat/completions`/`messages`/`generateContent`. `sync-careers` only reads a `careers-data.js` catalog (`AbortSignal.timeout`, `search_path`,`set_career_derived`); `Traffic/ai-*.js` local heuristics; `sarvamai` TTS **dev-only, not shipped** (`SARVAM_API_KEY` env, `*.py` excluded); `making.html` docs `@anthropic-ai/claude-code` + `ANTHROPIC_API_KEY="ollama"`. **Prompt-injection surface: N-A.** If AI is added, adopt the 23-point list below verbatim.

### Reference checklist (apply when adding AI)
- [ ] API keys in **server env vars** only.
- [ ] Wrap user input in XML tags (data, not orders).
- [ ] Scan every input with a **prompt-injection filter**.
- [ ] Treat every PDF/web page/email read as **hostile**.
- [ ] **`max_tokens`** on every request. **Timeout** every AI call.
- [ ] **`user_id` from session, never from AI.**
- [ ] Strip hidden text/HTML from files before the AI sees them.
- [ ] **Allowlist** exact tools; **validate every tool argument**.
- [ ] **All AI calls server-side, never browser.**
- [ ] **No AI write access to DB.**
- [ ] Cap input length server-side; **cap output tokens.**
- [ ] **Confirm button** before AI sends/deletes/pays.
- [ ] **Rate limit every user server-side.**
- [ ] **Canary token** in system prompt; block replies that leak it.
- [ ] **Force JSON output; reject schema-failing replies.**
- [ ] **RLS** in DB. **Sanitize every AI reply before rendering.**
- [ ] **Log every prompt+response with PII masked.**
- [ ] User messages in **user role**, never system.
- [ ] **Strip markdown images/links** from AI replies (data-leak).
- [ ] **Test own AI with prompt-injection attacks** before launch.
- [ ] Hard **budget caps + spend alerts + kill switch** (Raroque). Cap paid calls; reserve quota; prevent duplicate billable; cap retries; skip permanent errors. **Label AI-generated content.**

---

## G. APIs / abuse (35 points) — verdict for this repo

Mostly relevant **if a backend/API is added**; this repo's only "APIs" are `supabase/functions`
(`qr-api`,`sync-careers`) + Supabase RPC. Current state + checklist:

- [ ] Secret keys out of frontend; revoke leaked; separate test/prod keys — **PASS** + history scan.
- [ ] Bot checks on public forms; block fake signups; stop trial abuse — **Partial** (no CAPTCHA; `qr-api`; Supabase Auth limits=Platform).
- [ ] Per-user daily quotas; cap input tokens/chat history — **N-A / FAIL**.
- [ ] Verify paid access server-side; protect checkout; no card testing — **N-A** (no payments) / `is_admin`.
- [ ] **Rate limit per user + IP; simultaneous request limit; duplicate billable prevention; reserve quota before paid call; cap retries; skip permanent errors; cap output; cap paid third-party calls; daily caps; spending by user+service; spending spike detection; alert before budget; stop at budget; kill switch; test parallel can't bypass** — **FAIL/N-A** (no rate limits/no billing here; **still required before adding paid APIs**). 
- [ ] Lock models + token limits server-side — **N-A.**
- [ ] Limit verification emails/texts — **Platform.**
- [ ] Upload size + processing time; block zip bombs + giant images; signed expiring URLs; block public writes to storage; delete expired temp; log retention; **no recursive triggers; job timeouts; no overlapping jobs; batch size + query caps; cap autoscaling** — **PARTIAL** (`qr-media` 50MB+MIME; `AbortSignal.timeout`; `sync-careers` batch+timeout; **no recursive triggers**; `record_qr_scan WHEN OTHERS`; **no app rate limits**; `qr-media` public).
- [ ] `sync-careers` `isServiceRole` + `careers`-empty bootstrap — **RISK** (non-service-role allowed when empty; require service_role; constant-time compare).

---

## H. Reliability — "Apps That Don't Break" (5 pillars)

- [ ] **Data integrity:** link user/subscription/payment in DB; use transactions — **PARTIAL** (`accounts`↔`wallets`↔`user_profiles`; `upsert_wallet_balance`; **but `sync_account_progress`,`Allow*`,`certificates`**; no transactions on many migrations).
- [ ] **Resilient APIs:** timeouts; degrade gracefully — **PARTIAL** (`AbortSignal`,`WHEN OTHERS`,`Career` fallback local; some calls no timeout).
- [ ] **Server-side access control on every request; no relying on login screens/hidden buttons; no IDOR** — **PARTIAL/FAIL** (RLS+RPC; **`sync_account_progress`,`wallets`,`user_profiles`,`certificates`**).
- [ ] **Observability:** structured logs + error tracking; every step visible — **PARTIAL** (Vercel telemetry,`qr_events`,`npm`; no structured logging/alerting; `error.message` returned).
- [ ] **Safe deployments:** stage; secrets; rollback around DB migrations — see §D.

---

## I. GEO / AI-discoverability (24 checks) + classic SEO contract

Origin `https://advancedlogiclabs.dpdns.org`. **`scripts/seo-check.js` enforces a baseline and PASSES.**

1. [ ] `OAI-SearchBot` allowed in `robots.txt` — **PARTIAL** (only `*`; not listed). `robots.txt`.
2. [ ] Sitemap in Google Search Console + Bing Webmaster — **Process**. (`google-site-verification`.)
3. [ ] Verified AI crawlers not blocked (no Cloudflare block) — **PASS** + `OAI-SearchBot`/`Google-Extended`/`Applebot-Extended`/`Claude-Web`. No Cloudflare in repo. 
4. [ ] `curl` verify crawlers get raw HTML — **PASS(static)** + verify prod. `curl` recommended. `sw.js` not for crawlers. 
5. [ ] Crawlers can read public docs — **PARTIAL** (`llms.txt`; **`docs`,`SECURITY.md`,`README` not shipped**; `sitemap.html` noindex; `Database_Logic` noindex but listed in `llms.txt`).
6. [ ] HTML tables not screenshots — **PASS**.
7. [ ] SSR / build-time — **PASS** (+caveat app pages).
8. [ ] `robots.txt`: `Sitemap:` + real `lastmod` — **PARTIAL** (`Sitemap:` yes; `lastmod` hardcoded `2026-11-08`, not real; **no IndexNow**).
9. [ ] Correct canonicals — **PASS** + **`/civiclogic` rewrite→noindex `/Database_Logic` vs sitemap `/civiclogic`**; raw `<h1>503</h1>/<h1>404</h1>`.
10. [ ] IndexNow → Bing — **FAIL**.
11. [ ] Test buyer questions in ChatGPT (cited sources) — **Process**.
12. [ ] One clear sentence on homepage — **PASS** (+number drift).
13. [ ] Prices `/pricing` plain text OR free; `/pricing` exists — **PASS(free)** + **no `/pricing`** + remove false paid/free-mixed claims.
14. [ ] `SoftwareApplication` schema — **PASS**.
15. [ ] `Organization` + `sameAs` — **PARTIAL** (no `sameAs`,`contactPoint`,`email`).
16. [ ] `FAQPage` on visible FAQs; markup matches visible — **PARTIAL/FAIL** (schema-only FAQs; no visible FAQ; no check).
17. [ ] H2s as exact questions — **FAIL**.
18. [ ] Answer in first sentence below question — **PARTIAL** (schema `acceptedAnswer`; no visible to verify).
19. [ ] Competitor alternative pages — **PARTIAL** (`qr-compare`).
20. [ ] Head-to-head comparison tables — **PASS** (`qr-compare`) + unverified data.
21. [ ] Last-updated date matching `dateModified` — **FAIL** (no `dateModified`, no displayed last-updated; hardcoded `lastmod`; `terms/privacy` "April 2026").
22. [ ] Claim profiles on G2 + Capterra — **Process/FAIL**.
23. [ ] Pitch sources cited by Perplexity — **Process.**
24. [ ] Track AI traffic in GA4 + optimize — **FAIL** (no global GA4; per-QR owner pixels; no AI-source tagging).

### Classic SEO contract (AGENTS + `seo-check.js`, enforced, PASS)
- exactly one `<title>` (15-60), one meta description (70-165), one `<link rel=canonical>`==route, `<html lang>`, one viewport, `noindex` not on sitemap pages, full OG + Twitter card + existing images, `og:url`==canonical, JSON-LD parses, non-placeholder `<h1>`, `robots.txt` + `Sitemap:`, `llms.txt`, valid non-future `lastmod`, no dup titles/descs, `nonIndexableRoutes`, `X-Robots-Tag`, `cleanUrls`, correct origin. **No second CodeQL.**

---

## J. Compliance follow-ups tied to this repo

**Not legal advice; involve counsel.** Gaps to close for an EU/IN student audience + Indian IT Rules:
1. Flip cookie banner to **gate AdSense + telemetry until consent** (Consent Mode v2 / TCF); match copy; fix `/privacy.html#cookies-analytics`.
2. **Resolve ads contradiction:** either drop AdSense (`pagead2`, `ads.txt`, CSP `*.googlesyndication`,`googletagmanager`,`googleads`,`connect.facebook.net`,`*.google-analytics`,`www.facebook.com`,Pusher) **or** remove "zero ads/zero tracking/zero telemetry/no telemetry" from `llms.txt`,`home`,`terms`,`download`,`making`,`docs`. Disclose **Vercel telemetry, GA4, GTM, Facebook Pixel, Google Fonts/CDNs, Gemini**. Don't load AdSense on privacy/terms/noindex/children pages. QR pixels = owner-configured; disclose for scanners.
3. **Partnership/IP:** remove or evidence **Mumbai Police/Sneh Asha/school logos + "Partnered/Sponsored/Authorized Joint Commissioner" + issuing certificates in their name**; add no-endorsement disclaimer; correct alt. Get written permission; separate "built by CoL" from "partnered".
4. **Children:** add minimum-age + parental-consent + child-safe-data clause; review `prof-age`,`accounts.age`,`grade`, AdSense on school pages; consider disabling ads/telemetry for child profiles.
5. **Consent record:** add privacy+terms accept checkbox + versioned, server-recorded acceptance (`terms_accepted_at`,`terms_version`); replace accept-all; un-precheck.
6. **Retention + data rights:** per-type retention; **self-service account deletion + data export**; no auto-training; DPA + full subprocessor list; verify Supabase/Vercel/Google DPA. 
7. **License:** pick **MIT OR proprietary** (not both); ship `LICENSE`,`CREDITS`/NOTICE; ship third-party attribution; serve `docs` if "public docs"; publish `.well-known/security.txt`. `npm audit` + license scan + `gitleaks`.
8. **Truthfulness:** reconcile counts (16/12/19; 57/54; 480/515; six vs 3+3 vs "John Doe"; `admin` sample; `classoflearners.com/.vercel.app` vs `advancedlogiclabs.dpdns.org`); drop `John Doe`; `/civiclogic`↔`/Database_Logic`; MIT vs proprietary; "paid feature unlocked free"; "Review Gate"; `qr-compare` ratings + `dateModified`.
9. **`/pricing` + refund + DMCA + auto-renew + `sameAs` + `contactPoint` + `dateModified` + IndexNow + global GA4.**
10. **CSP enforce; add `*.key`/`*.pem` ignore; fix `sync_account_progress`/`wallets`/`user_profiles`/`certificates`; rate limits; restrict `qr-api` CORS; `qr-media` private + drop `image/svg+xml`.**

---

## K. Reusable process (recommended pipeline)

1. **Package → legal/trust → security → data-loss → safe-deploy → GEO/SEO** checklists green before launch.
2. `npm run build` (production-check + seo-check + security-check **must pass**) → `node scripts/audit-pages.js` → `npm test` → `npm run typecheck` → `npx eslint . --quiet` → `npm run security:audit`.
3. **RLS:** every table `ENABLE ROW LEVEL SECURITY`; least-privilege; no `WITH CHECK(true)`; no privileged fields user-editable; `SECURITY DEFINER` re-checks `auth.uid()`; `set search_path`; `REVOKE PUBLIC`; service_role server-only.
4. **Migrations:** expand/contract; no destructive same-step; `lock_timeout`/`statement_timeout`; transaction; test on `npx supabase start`; single job; no overlap; backup+restore test; compatible old+new.
5. **Secrets:** `.env.local`; ignore `*.key`,`*.pem`,`*.db`,`.env*`; server-only keys; `gitleaks` in CI; no literal keys.
6. **Verify production:** `curl` raw HTML; headers (`curl -I`); CSP enforce; GSC/Bing + IndexNow; `llms.txt`; canonical; noindex.
7. **No unsupported claims; obtain permissions; correct legal/consent; no dark patterns.**

---

## Supabase RLS test template (from audit §recommended verification)

```sql
SELECT schemaname,tablename,rowsecurity FROM pg_tables WHERE schemaname='public';        -- rowsecurity=t all
SELECT schemaname,tablename,policyname,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='public'; -- no true-write
SELECT proname,prosecdef,proconfig FROM pg_proc WHERE proname IN
 ('sync_account_progress','verify_certificate_token','is_admin','get_full_leaderboard','upsert_wallet_balance','reset_qr_scans','lookup_dynamic_qr','record_qr_scan','register_account','authenticate_account');
-- SECURITY DEFINER + set search_path + ownership re-check; REVOKE PUBLIC
```
Vitest (local `npx supabase start`, reset in `beforeEach`): two `authenticated` users A/B + anon; blocked `UPDATE` returns **0 rows** (not error); `sync_account_progress` revoked for anon + own `p_account_id` + cannot set `p_wallet`; no `WITH CHECK(true)`; can't set `role`/score/`verified`/`is_completed`; `qr_workspace_members` can't self-escalate `owner`.

---

## Corrective migration

See `supabase/migrations/20261204_harden_progress_wallets_and_privileged_fields.sql`.
**NOT applied.** Test on a clean local `npx supabase start`, inspect `pg_policies`, run adversarial tests, then `supabase db push`. It uses `DROP POLICY IF EXISTS` + `REVOKE`, `SECURITY INVOKER`, `search_path`, `lock_timeout`, wraps in `BEGIN/COMMIT`, and **does not** delete data. Because this repo can't run a live DB, also verify tables that are patched-but-not-created here exist before applying, and confirm nothing legitimately relies on `sync_account_progress` being anon-callable (grep app usage; `col-auth.js`,`Traffic`,`react-src`).

### App changes still needed (not auto-applied; product decisions)
- **CSP-Report-Only → enforcing `Content-Security-Policy`.** (`vercel.json`, `Traffic/vercel.json`.)
- **Ads/consent** + **remove zero-ads/zero-tracking claims** or **remove AdSense/telemetry**.
- **`*.key`,`*.pem`** gitignore + not in `.vercelignore`/`build.js`. (Tiny safe edit; left for review.)
- **`Organization.sameAs`, `contactPoint`, `dateModified`, `/pricing`, IndexNow, GA4, visible FAQ + H2-questions.**
- **CORS** `qr-api` `*` → app origin; **rate limits**; **`qr-media`** private + drop `image/svg+xml`; `col-auth` `persistSession:false`+`HttpOnly` (Platform verify).
- **A11y tests** (axe) + **contrast audit**; **`gitleaks`**; **SBOM/license scan**.
- **`qr-compose.js`,`scripts/career-research.js` lint-error fixes already applied.** (`npx eslint --quiet` exit 0.)
