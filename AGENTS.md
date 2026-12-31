# AGENTS.md — Class Of Learners (Vercel workspace)

> Keep `AGENTS.md`, `CLAUDE.md`, and `GEMINI.md` in sync whenever repository conventions, paths, or build rules change.

## What this repository is

A static, multi-app site for a student studio in Mumbai. Runtime is hand-written HTML/CSS/JS plus two Vite/Three.js apps (`Traffic/`, `Terra3D/`). There is no server runtime: Vercel serves the committed `dist/` tree (`outputDirectory: "dist"` in `vercel.json`).

Deeper docs: `README.md` (how it works), `SECURITY.md` (policy & controls), `docs/wiki/` (architecture, routes, auth, deployment).

## Commands

| Task | Command |
|------|---------|
| Serve source locally (port 3000) | `node local_server.js` |
| Build the deploy tree | `npm run build` |
| Typecheck `react-src/` | `npm run typecheck` |
| Lint / format | `npm run lint` / `npm run format` |
| Root smoke tests | `npm test` |
| Audit pages and references | `node scripts/audit-pages.js` |
| Refresh missing page metadata | `node scripts/refresh-page-meta.js` (`--check` to preview) |
| Re-derive published numbers | `node scripts/fact-check.js`, `scripts/fact-terra3d.js`, `scripts/fact-codepaths.js` |
| Traffic app (separate deps) | `cd Traffic && npm ci && npm run dev` |
| Terra3D app (separate deps) | `cd Terra3D && npm install && npm run dev` |

`npm run build` runs `build.js`: validate maintained Traffic levels (`level1,level5,level_custom`) → validate career data → recreate `dist/` → copy the filtered tree → bundle `react-src/GamePage.tsx` with esbuild into `dist/Traffic/simulator-bundle.js`. Its `postbuild` then runs `production-check`, `seo-check`, and `security-check`. **All three must pass.**

## Layout

| Path | Role |
|------|------|
| `*.html` (38 root pages) | Public + internal pages; `home.html` is copied to `dist/index.html` and serves `/` |
| `assets/images/` | Live site images (`Icon.png`, `Class.png`, `ATI *.webp`, `ati-1.webp`, `gesture.webp`, `solar*.webp`, `sneh-logo.*`, `bmc-button.svg`) |
| `assets/logos/`, `assets/*.jpg` | Logos and solar system textures |
| `og/` | Social preview images (`og:image` / `twitter:image`); required by `seo-check.js` |
| `col-ui.js` / `col-ui.css` | Shared core: nav, theme, design tokens, primitives |
| `col-auth.js` | Supabase auth, session state |
| `col-router.js` + `config.json` | Routing and publishable runtime config |
| `col-3d.js`, `col-3d/` | Procedural 3D background and modular scenes |
| `Traffic/` | Driving simulator + Academy (own package, 58 levels in `Traffic/level-catalog.js`) |
| `Terra3D/` | Standalone WebGL globe app (own package, 178 unique countries / 194 records) |
| `react-src/` | Only TS folder bundled by Vercel (`GamePage.tsx` → `dist/Traffic/simulator-bundle.js`) |
| `traffic-ts/` | Reference-only TS library (excluded from `build.js` and `tsconfig.json`) |
| `dist/` | **Committed** deploy artifact (~306 MB, 733 files, 49 HTML pages). Regenerate; never hand-edit |
| `skills/` | Single consolidated local folder for agent skill junctions (targets live in `~/.agents/skills/`) |
| `scripts/` | Dev-only checks and generators; excluded from the deploy |
| `docs/wiki/` | Architecture, route, auth, and deploy documentation |
| `docs/archify/` | Archived architecture diagram HTML |
| `supabase/` | DB migrations, edge functions, and email templates; excluded from the deploy |
| `scratch/` | Local-only prototypes and SQL seed files; excluded from the deploy |

## Rules that break the build or the site

- **`build.js` is deny-list based.** Anything not excluded ships to production. Review new files before building; the checker is not a substitute for review.
- **Published numbers are generated, never hand-written.** Career pathways (565), Terra3D countries (178 unique of 194 records), Traffic levels (58: 54 numbered + 4 bonus), app counts (16), and line counts all come from the data. Change the data, run `scripts/fact-*.js`, then update copy in pages, `README.md`, `SECURITY.md`, `llms.txt`, and `docs/wiki/`.
- **SEO contract.** `seo-check.js` ties `sitemap.xml` to the pages it lists: one title, one description, one canonical matching the route, complete Open Graph + Twitter card tags, existing `og/*.jpg` absolute URLs, a document `lang`, one viewport tag, JSON-LD, and a non-placeholder `<h1>`. New public pages must be added to `sitemap.xml` **and** carry those tags.
- **Missing references are warnings, not errors.** `production-check.js` only warns on missing internal files; run `node scripts/audit-pages.js` after moving or deleting any asset.
- **`security-check.js` asserts specific invariants.** `SECURITY.md` must exist; `col-auth.js` must not persist a live session to `localStorage`; QR passwords must use PBKDF2; Electron security flags stay enabled; Traffic objective list must match the engine; and **do not add a second CodeQL workflow** — it conflicts with the repo's existing default analysis.
- **Service worker cache bumps.** Whenever root images, CSS, or core JS paths change, bump `CACHE_NAME` and `SW_VERSION` in `sw.js` (currently `col-cache-v23` / `2026-12-31-v1`) so returning users don't hit stale cached paths.
- **Do not delete:**
  - `favicon.ico` (requested automatically at `/favicon.ico`)
  - `og/*.jpg` (required by `seo-check.js`)
  - `59e58c74f1445d6cf2346bcda53ade9c.html` (Twilio domain verification)
  - `Traffic/story/*.js` (loaded by relative path in `Traffic/Driving.html`)
  - Live `Traffic/Models/` and `Traffic/audio/` assets
- `Traffic/dist`, `Traffic/dist-electron`, `Terra3D/build`, `Terra3D/dist` are generated and not committed.
- Only `react-src/GamePage.tsx` is bundled by `build.js`. `Traffic/src/` belongs to the separate Vite app (`cd Traffic && npm run build:web`), and `traffic-ts/` is reference-only.
- `config.json` is publishable — never put secrets in it. `.env.local` is local-only.

## Security Automation (`.github/`)

- `dependabot.yml` — weekly updates for root npm, `Traffic/` npm, and GitHub Actions
- `.github/codeql/codeql-config.yml` — exclusions for GitHub's default CodeQL analysis
- `.github/workflows/devskim.yml` — Microsoft DevSkim security pattern scanning
- `.github/workflows/defender-for-devops.yml` — Microsoft Security DevOps (MSDO)
- `.github/workflows/gitleaks.yml` — Gitleaks secret scanning
- `.github/workflows/dependency-review.yml` — PR dependency vulnerability gate
- `.github/workflows/security-checks.yml` — runs `npm run typecheck` and `scripts/security-check.js`

## Conventions

- Prettier: no semicolons, single quotes, 2-space indent, print width 200.
- Theme lives in `localStorage.theme` (`'light'`/`'dark'`); toggle the `lm` class on **both** `<html>` and `<body>`.
- `Traffic/` is a separate npm package with its own `package.json` and lockfile. The root is not an npm workspace.
- Keep `AGENTS.md`, `CLAUDE.md`, and `GEMINI.md` in sync.
