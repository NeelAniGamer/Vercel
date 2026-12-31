const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const failures = [];

// `.vercelignore` strips CI-only and desktop-only paths from the source upload,
// so those inputs are optional during a Vercel build and required locally.
const deployUploaded = process.argv.includes('--allow-missing-sources');
const optional = new Set(deployUploaded ? ['Traffic/electron/main.ts', 'Traffic/electron/main.js', 'Traffic/col-auth.js', '.github/codeql/codeql-config.yml', 'SECURITY.md'] : []);

const checked = [];
const skipped = [];

function read(relativePath) {
  const fullPath = path.join(root, relativePath);
  if (!fs.existsSync(fullPath)) {
    if (optional.has(relativePath)) {
      if (!skipped.includes(relativePath)) {skipped.push(relativePath);}
      return '';
    }
    failures.push(`Missing required security file: ${relativePath}`);
    return '';
  }
  if (!checked.includes(relativePath)) {checked.push(relativePath);}
  return fs.readFileSync(fullPath, 'utf8');
}

function requireMatch(relativePath, pattern, message) {
  const source = read(relativePath);
  if (source && !pattern.test(source)) {failures.push(`${relativePath}: ${message}`);}
}

function rejectMatch(relativePath, pattern, message) {
  const source = read(relativePath);
  if (source && pattern.test(source)) {failures.push(`${relativePath}: ${message}`);}
}

const electronFiles = ['Traffic/electron/main.ts', 'Traffic/electron/main.js'];
for (const file of electronFiles) {
  rejectMatch(file, /allowRunningInsecureContent\s*:\s*true/i, 'insecure Electron content execution is enabled');
  rejectMatch(file, /webSecurity\s*:\s*false/i, 'Electron web security is disabled');
  rejectMatch(file, /disable-web-security/i, 'Electron web security is disabled by command-line switch');
  rejectMatch(file, /allow-file-access-from-files/i, 'Electron file access is broadened by command-line switch');
  requireMatch(file, /contextIsolation\s*:\s*true/i, 'Electron context isolation must remain enabled');
  requireMatch(file, /nodeIntegration\s*:\s*false/i, 'Electron Node integration must remain disabled');
  requireMatch(file, /sandbox\s*:\s*true/i, 'Electron renderer sandbox must remain enabled');
  requireMatch(file, /setWindowOpenHandler/, 'Electron must enforce setWindowOpenHandler to deny unexpected popups');
  requireMatch(file, /isAllowedExternalUrl/, 'Electron must validate external URL protocol before shell.openExternal');
  requireMatch(file, /ALLOWED_KEY_RE\s*=\s*\/\^\(\?:mth4\|traffic_/, 'Electron importSave must enforce strict save-key allowlist');
  rejectMatch(file, /startsWith\(['"]col_['"]\)/, 'Electron exportSave must not export col_ auth/profile keys');
}

rejectMatch('admin.html', /col-admin-2026|coladmin2026|CoL@Admin2026|admin123/, 'admin.html must not contain hardcoded passkeys');
requireMatch('admin.html', /<nav\s+class="top-nav"\s+hidden\s+inert\s+aria-hidden="true"/, 'admin navbar must remain hidden and inert while locked');
requireMatch('admin.html', /<div\s+class="container"\s+hidden\s+inert\s+aria-hidden="true"/, 'admin workspace container must remain hidden and inert while locked');
requireMatch('admin.html', /destination_url/, 'admin QR management must target Supabase destination_url column');
rejectMatch('admin.html', /\.from\(['"]qr_codes['"]\)[\s\S]{0,220}\btarget_url\b/, 'admin qr_codes queries must not use legacy target_url column');
rejectMatch('admin.html', /sessionStorage\.setItem\(\s*['"]col_gh_pat['"]/, 'admin GitHub PAT must not be persisted in sessionStorage');
rejectMatch('admin.html', /encodeURI\(\s*csvContent\s*\)|['"]data:text\/csv/, 'admin CSV export must use Blob download instead of data:text/csv URI');
requireMatch('admin.html', /safeCsvCell/, 'admin CSV export must neutralize spreadsheet formulas');
requireMatch('admin.html', /sandbox\s*=\s*['"]allow-scripts allow-same-origin['"]/, 'admin preview iframes must enforce sandbox attribute');
rejectMatch('admin.html', /href="qr-editor\.html"[^>]*target="_blank"(?![^>]*rel="noopener)/, 'external target=_blank links must include rel=noopener');

rejectMatch('col-nav.js', /av\.innerHTML\s*=\s*'<img/, 'col-nav.js must not inject avatar URLs via innerHTML');
rejectMatch('col-nav.js', /localStorage\.(?:getItem|setItem)\(\s*['"]col_user['"]/, 'col-nav.js must not read or write cached col_user in localStorage');
rejectMatch('Traffic/Driving.html', /Mode:\s*\$\{mode/, 'Driving.html must not inject raw URL mode parameter into innerHTML');
requireMatch('supabase/functions/qr-api/index.ts', /isAllowedCnameTarget/, 'qr-api must use strict DNS CNAME target matching');
requireMatch('supabase/functions/qr-api/index.ts', /isSafeDestination/, 'qr-api must validate destination_url schemes');

for (const authFile of ['col-auth.js', 'Traffic/col-auth.js']) {
  const auth = read(authFile);
  if (/localStorage\.setItem\(\s*['"]col_user['"]/.test(auth)) {
    failures.push(`${authFile}: live session identity is still written to localStorage`);
  }
  if (/localStorage\.setItem\(\s*['"](?:col_active_local_user|traffic_local_user)['"]\s*,\s*JSON\.stringify\((?:fullAcc|storedUser|profileWithCredentials)\)/i.test(auth)) {
    failures.push(`${authFile}: a local profile write uses an unsanitized credential-bearing object`);
  }
}
for (const uiFile of ['col-ui.js', 'Traffic/col-ui.js']) {
  rejectMatch(uiFile, /localStorage\.setItem\(\s*['"]col_user['"]/, `${uiFile} must not persist signed-in col_user in localStorage`);
  rejectMatch(uiFile, /ColCookie\.(?:set|get)\(\s*['"]col_user['"]/, `${uiFile} must not persist signed-in col_user in cookies`);
}
rejectMatch('Traffic/TrafficDashboard.html', /localStorage\.getItem\(\s*['"]col_user['"]/, 'TrafficDashboard must not use a cached session identity');

requireMatch('local_server.js', /'127\.0\.0\.1'/, 'local_server.js must bind loopback 127.0.0.1 by default');
rejectMatch('local_server.js', /Access-Control-Allow-Origin['"]?\s*,\s*['"]\*['"]/, 'local_server.js must not send wildcard Access-Control-Allow-Origin');
requireMatch('local_server.js', /BLOCKED_DIRS/, 'local_server.js must block internal project directories');
requireMatch('local_server.js', /isBlockedSegments/, 'local_server.js must reject dotfiles and internal config files');
requireMatch('local_server.js', /realpathSync/, 'local_server.js must resolve symlinks before serving');
requireMatch('local_server.js', /X-Frame-Options/, 'local_server.js must emit clickjacking protection header');
requireMatch('local_server.js', /X-Content-Type-Options/, 'local_server.js must emit nosniff header');

rejectMatch('vercel.json', /"Content-Security-Policy-Report-Only"/, 'vercel.json must enforce Content-Security-Policy instead of Report-Only');
requireMatch('vercel.json', /"Content-Security-Policy"/, 'vercel.json must include enforcing Content-Security-Policy header');
requireMatch('vercel.json', /"X-Frame-Options"[\s\S]{0,60}"DENY"/, 'vercel.json must enforce X-Frame-Options: DENY');
requireMatch('vercel.json', /"X-Content-Type-Options"[\s\S]{0,60}"nosniff"/, 'vercel.json must enforce X-Content-Type-Options: nosniff');

requireMatch('col-3d.js', /s\.integrity\s*=\s*['"]sha384-/, 'col-3d.js must pin SRI integrity on cdnjs Three.js');
requireMatch('col-3d.js', /s\.crossOrigin\s*=\s*['"]anonymous['"]/, 'col-3d.js must set crossOrigin=anonymous for SRI');
requireMatch('q.html', /(?:function\s+safeMedia|const\s+safeMedia\s*=)/, 'q.html must sanitize media URLs before DOM insertion');
rejectMatch('dashboard.html', /onclick="copyToClipboard\(/, 'dashboard.html must not interpolate trophy names into inline onclick handlers');
rejectMatch('verify.html', /getElementById\(['"]loading['"]\)/, 'verify.html must reference #loader rather than #loading');

// Enforce absence of synchronous document.write and UTF-8 mojibake in maintained UI sources.
const mojibakeRe = /(?:Â·|Â°|Â±|Â©|Â®|Â«|Â»|â€”|â€“|â€‘|â€™|â€˜|â€œ|â€\u009d|â€¦|â€¢|â†’|â† |âœ“|âœ”|âœ•|âœ–)/;
const sourceDirs = new Set(['Traffic', 'cast', 'Ansh', 'react-src']);
const skipDirs = new Set(['node_modules', 'dist', '.git', 'dist-electron', 'models', 'Models', 'audio', 'Assets', 'assets', 'docs']);
const scanTargets = [];
function collectSources(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith('.')) {continue;}
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (skipDirs.has(ent.name)) {continue;}
      if (dir === root && !sourceDirs.has(ent.name)) {continue;}
      collectSources(full);
    } else if (/\.(?:html|js|mjs|ts|tsx|css)$/i.test(ent.name)) {
      if (ent.name === 'simulator-bundle.js' || ent.name.endsWith('.min.js')) {continue;}
      scanTargets.push(full);
    }
  }
}
collectSources(root);
for (const full of scanTargets) {
  const rel = path.relative(root, full).replace(/\\/g, '/');
  if (rel === 'scripts/security-check.js') {continue;}
  const text = read(rel);
  if (!text) {continue;}
  if (rel.endsWith('.html') && /document\.write\s*\(/i.test(text)) {
    failures.push(`${rel}: contains unsafe synchronous document.write()`);
  }
  if (mojibakeRe.test(text)) {
    failures.push(`${rel}: contains UTF-8 mojibake characters`);
  }
}

requireMatch('qr-dynamic.js', /withoutPlaintextPassword/, 'QR storage must strip plaintext password fields');
rejectMatch('qr-dynamic.js', /hashPassword\s*:\s*function/, 'weak legacy QR password hashing is still present');
requireMatch('qr-dynamic.js', /PBKDF2/, 'QR password verifiers must use PBKDF2');
requireMatch('q.html', /checkPassword\(code, val\)/, 'QR password verification must use the secure verifier');
rejectMatch('q.html', /entry\.password\b/, 'QR pages must not read a plaintext password field');

// The repository's CodeQL analysis is configured in the GitHub code-scanning
// settings, which consume `.github/codeql/codeql-config.yml`. Do not add a
// second CodeQL workflow: two analyses uploading the same language category for
// one ref make the analyze step fail.
if (fs.existsSync(path.join(root, '.github/workflows/codeql.yml'))) {
  failures.push('.github/workflows/codeql.yml: a duplicate CodeQL workflow conflicts with the repository code-scanning setup');
}

const codeqlConfig = read('.github/codeql/codeql-config.yml');
if (codeqlConfig) {
  for (const pattern of ['.agents/**', 'Traffic/.agents/**', 'dist/**', 'Traffic/Models/**']) {
    if (!codeqlConfig.includes(pattern)) {failures.push(`.github/codeql/codeql-config.yml: missing exclusion ${pattern}`);}
  }
}

if (!fs.existsSync(path.join(root, 'SECURITY.md'))) {
  if (optional.has('SECURITY.md')) {
    if (!skipped.includes('SECURITY.md')) {skipped.push('SECURITY.md');}
  } else {
    failures.push('SECURITY.md is missing');
  }
}

// No objective may be able to hang forever. Two separate guarantees:
//   1. Every objective a level declares has a real engine branch. A target
//      with no branch used to be auto-completed after 3 seconds, which handed
//      the player credit for something they never did.
//   2. If a future level introduces a target with no branch, the bounded
//      guard still fires so the level cannot softlock, and it logs loudly.
requireMatch('Traffic/game_core.js', /_isUnhandledTaskTarget\(t\)/, 'task completion must guard against targets the engine cannot resolve');
requireMatch('Traffic/game_core.js', /UNHANDLED_TASK_DWELL_FRAMES/, 'the unhandled-objective guard must have a bounded dwell');
requireMatch('Traffic/Driving.html', /unhandled-task-targets\.js/, 'Driving.html must load the generated unhandled-objective list');
requireMatch('Traffic/Driving.html', /task-evaluators\.js/, 'Driving.html must load the objective evaluators');
requireMatch('Traffic/game_core.js', /COL_TASK_EVALUATORS/, 'the task loop must dispatch to the objective evaluators');

// The generated backlog must be empty. Regenerating it is cheap and is the
// only way to know the list matches the current engine, so do it here rather
// than trusting a committed file.
try {
  const { execFileSync } = require('child_process');
  const out = execFileSync(process.execPath, [path.join(root, 'Traffic/tools/gen-unhandled-task-targets.js')], {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  const m = out.match(/unhandled:\s*(\d+)/);
  const count = m ? parseInt(m[1], 10) : -1;
  if (count !== 0) {
    failures.push(`Traffic: ${count} declared objective(s) still have no engine branch. Run node Traffic/tools/gen-unhandled-task-targets.js and implement them in Traffic/task-evaluators.js.`);
  }
} catch (e) {
  failures.push(`Traffic: could not regenerate the unhandled-objective list: ${e.message}`);
}

// The level linter must agree. It is the check that catches a new level
// declaring a target nobody implemented.
try {
  const { execFileSync } = require('child_process');
  execFileSync(process.execPath, [path.join(root, 'Traffic/tools/validate-levels.js')], {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
} catch (e) {
  const out = (e.stdout || '') + (e.stderr || '');
  const summary = (out.match(/(\d+) levels checked: (\d+) error\(s\)/) || []).slice(1).join(' errors, ');
  failures.push(`Traffic: level linter reports errors (${summary || 'see node Traffic/tools/validate-levels.js'}). A level task with no engine branch never completes.`);
}

// The dead-asset manifest decides which 3D files are omitted from the deploy.
// Its filename pattern is the part most likely to break silently, because a
// broken character class would start marking live assets as dead, and the
// symptom is a missing model in one level rather than a failed build. So the
// pattern is tested, and the manifest is checked against the observed browser
// requests so a stale or hand-edited list cannot ship.
try {
  const { execFileSync } = require('child_process');
  execFileSync(process.execPath, [path.join(root, 'Traffic/tools/test-asset-regex.js')], {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
} catch (e) {
  failures.push(`Traffic: the dead-asset filename pattern test failed. ${((e.stdout || '') + (e.stderr || '')).trim().split('\n')[0]}`);
}

if (failures.length) {
  console.error('Security regression check failed:');
  for (const failure of failures) {console.error(` - ${failure}`);}
  process.exit(1);
}

console.log(`Security regression check passed (${checked.length} source files).`);
if (skipped.length) {console.log(`Skipped ${skipped.length} file(s) excluded from the deploy source upload: ${skipped.join(', ')}`);}
