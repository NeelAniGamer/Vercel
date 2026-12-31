# CLAUDE.md — Class Of Learners (Vercel workspace)

This file mirrors [AGENTS.md](AGENTS.md) so Claude Code has the same repository context. Keep `AGENTS.md`, `CLAUDE.md`, and `GEMINI.md` in sync.

## Quick Context

- **What:** Static multi-app student engineering studio site (Mumbai). No server runtime; Vercel serves the committed `dist/` folder (`outputDirectory: "dist"` in `vercel.json`).
- **Source of truth:** `AGENTS.md`, `README.md`, `SECURITY.md`, `docs/wiki/`.
- **Root HTML pages:** 38 (`home.html` is copied to `dist/index.html`).
- **Images:** Live root images live in `assets/images/` (except `favicon.ico` at root and `og/*.jpg` in `og/`).
- **Skills:** Consolidated under `skills/` (junctions pointing to `~/.agents/skills/`). Do not recreate per-tool dot-folder wrappers (`.adal`, `.claude`, `.cursor`, etc.) in the repo root.
- **TypeScript:** Only `react-src/GamePage.tsx` (17 files) is bundled by `build.js` into `dist/Traffic/simulator-bundle.js`. `Traffic/src/` belongs to the separate Vite build (`cd Traffic && npm run build:web`), and `traffic-ts/` is reference-only.

## Essential Commands

```bash
node local_server.js          # Serve source tree locally on :3000
npm run build                 # Validate + rebuild dist/ + run postbuild checks
npm run typecheck             # tsc --noEmit on react-src/
npm run lint                  # ESLint on first-party JS/TS
npm test                      # Traffic smoke test + startup-stub check
node scripts/audit-pages.js   # Resolve all internal src/href refs against built tree
cd Traffic && npm ci && npm run dev
cd Terra3D && npm install && npm run dev
```

## Critical Rules

1. **`build.js` is deny-list based.** New files ship to production unless excluded.
2. **Never hand-edit `dist/`.** Always regenerate via `npm run build`.
3. **Never add a second CodeQL workflow.** GitHub's default CodeQL analysis already uses `.github/codeql/codeql-config.yml`.
4. **Never delete:** `favicon.ico`, `og/*.jpg`, `59e58c74f1445d6cf2346bcda53ade9c.html` (Twilio verification), `Traffic/story/*.js`, or live `Traffic/Models/` and `Traffic/audio/` assets.
5. **Security invariants (`scripts/security-check.js`):** `SECURITY.md` must exist; `col-auth.js` must not store live sessions in `localStorage`; QR passcodes must use salted PBKDF2; Electron security flags stay enabled.
6. **Cache invalidation:** Bump `CACHE_NAME` and `SW_VERSION` in `sw.js` when changing core JS/CSS/image paths.
7. **Secrets:** Never put secrets in `config.json` or commit `.env*`, `*.db`, or `*.sqlite`.
8. **Formatting:** Prettier — no semicolons, single quotes, 2-space indent, print width 200.
9. **Theme:** Toggle `lm` class on **both** `<html>` and `<body>`.
