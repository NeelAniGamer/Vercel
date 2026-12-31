const http = require('http');
const fs = require('fs');
const path = require('path');

const HOST = process.env.HOST && String(process.env.HOST).trim() ? String(process.env.HOST).trim() : '127.0.0.1';
const PORT = process.env.PORT && Number(process.env.PORT) > 0 ? Number(process.env.PORT) : 3000;
const ROOT_DIR = fs.realpathSync(__dirname);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.apk': 'application/vnd.android.package-archive',
  '.exe': 'application/octet-stream',
  '.bin': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wasm': 'application/wasm'
};

const BLOCKED_DIRS = new Set([
  'node_modules', 'scripts', 'supabase', 'docs', 'react-src', 'electron',
  'scratch', 'skills', 'tools', 'tests', 'shots', 'research', 'traffic-ts',
  '__pycache__', 'android', 'build', 'dist-electron', 'dist-web', 'output',
  'recordings', 'screenshots'
]);

const BLOCKED_FILES = new Set([
  'package.json', 'package-lock.json', 'tsconfig.json', 'eslint.config.js',
  'opencode.json', 'skills-lock.json', 'vercel.json', 'local_server.js',
  'serve.js', 'server.js', 'build.js', 'build_scenes.js', 'agents.md',
  'readme.md', 'security.md', 'plan.md', 'projects.md', 'findings.md',
  'progress.md', 'task_plan.md', 'license'
]);

const BLOCKED_EXT_RE = /\.(?:db|sqlite|sqlite3|py|ts|tsx|jsx|md|bak|spec|log|env|7z|bat)$/i;

const REDIRECTS = {
  '/how-it-was-made': '/making',
  '/engine': '/solar',
  '/Traffic/TrafficSetup': '/Traffic/Academy',
  '/Traffic/TrafficSetup.html': '/Traffic/Academy'
};

const REWRITES = {
  '/': 'home.html',
  '/hub': 'index.html',
  '/hub.html': 'index.html',
  '/cast': 'CastFlow.html',
  '/castflow': 'CastFlow.html',
  '/castflow.html': 'CastFlow.html',
  '/perceptus': 'gesture.html',
  '/friday': 'download.html',
  '/col-game': 'download.html',
  '/database_logic': 'Database_Logic.html',
  '/index-og': 'index1.html',
  '/ansh': path.join('Ansh', 'index.html')
};

// decodeURIComponent throws a URIError on malformed input such as "/%zz", which would take the
// whole server down, so decode defensively and refuse anything unusable.
function decodeUrlPath(urlPath) {
  const raw = String(urlPath == null ? '' : urlPath).split('?')[0];
  let decoded;
  try {
    decoded = decodeURIComponent(raw);
  } catch (e) {
    return null;
  }
  return decoded.indexOf('\0') === -1 ? decoded : null;
}

// Rebuild the request as a relative path from its real segments, rejecting ".." instead of
// trying to strip it. Refusing traversal outright means the value handed to path.resolve()
// only ever contains literal child segments, so it stays normalized and relative and the
// containment check below is the single authority on whether a request may leave the root.
function toSafeRelative(decoded) {
  const segments = [];
  for (const segment of decoded.split(/[\\/]+/)) {
    if (segment === '' || segment === '.') {continue;}
    if (segment === '..') {return null;}
    segments.push(segment);
  }
  return segments;
}

function isBlockedSegments(segments) {
  if (!segments.length) {return false;}
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const lower = seg.toLowerCase();
    if (seg.startsWith('.') && lower !== '.well-known') {return true;}
    if (i < segments.length - 1 && BLOCKED_DIRS.has(lower)) {return true;}
  }
  const leaf = segments[segments.length - 1].toLowerCase();
  if (BLOCKED_FILES.has(leaf) || /^\.env(?:\..*)?$/i.test(leaf) || BLOCKED_EXT_RE.test(leaf)) {
    return true;
  }
  // Allow built /Traffic/simulator-bundle.js from dist/, but block arbitrary direct dist/ browsing
  if (segments[0].toLowerCase() === 'dist') {return true;}
  return false;
}

function isExistingFileInsideRoot(candidatePath) {
  try {
    if (!fs.existsSync(candidatePath) || !fs.statSync(candidatePath).isFile()) {return null;}
    const real = fs.realpathSync(candidatePath);
    if (!real.startsWith(ROOT_DIR + path.sep) && real !== ROOT_DIR) {return null;}
    return real;
  } catch (e) {
    return null;
  }
}

function resolvePath(urlPath) {
  const clean = decodeUrlPath(urlPath);
  if (clean === null) {return null;}

  const normalizedRoute = clean === '/' ? '/' : clean.replace(/\/+$/, '');
  const lowerRoute = normalizedRoute.toLowerCase();

  // Handle /r/:code short-link rewrite to q.html
  if (/^\/r\/[a-z0-9_-]{2,64}$/i.test(normalizedRoute)) {
    return isExistingFileInsideRoot(path.join(ROOT_DIR, 'q.html'));
  }

  // Serve built React simulator bundle when running against repo root
  if (normalizedRoute === '/Traffic/simulator-bundle.js') {
    const rootBundle = isExistingFileInsideRoot(path.join(ROOT_DIR, 'Traffic', 'simulator-bundle.js'));
    if (rootBundle) {return rootBundle;}
    const distBundle = isExistingFileInsideRoot(path.join(ROOT_DIR, 'dist', 'Traffic', 'simulator-bundle.js'));
    if (distBundle) {return distBundle;}
  }

  if (Object.prototype.hasOwnProperty.call(REWRITES, normalizedRoute) || Object.prototype.hasOwnProperty.call(REWRITES, lowerRoute)) {
    const mapped = REWRITES[normalizedRoute] || REWRITES[lowerRoute];
    return isExistingFileInsideRoot(path.join(ROOT_DIR, mapped));
  }

  const segments = toSafeRelative(clean);
  if (segments === null || isBlockedSegments(segments)) {return null;}

  const safeRel = segments.join(path.sep);
  const directPath = path.resolve(ROOT_DIR, safeRel);
  if (!directPath.startsWith(ROOT_DIR + path.sep) && directPath !== ROOT_DIR) {
    return null;
  }

  const directFile = isExistingFileInsideRoot(directPath);
  if (directFile) {return directFile;}

  const htmlFile = isExistingFileInsideRoot(directPath + '.html');
  if (htmlFile) {return htmlFile;}

  if (fs.existsSync(directPath) && fs.statSync(directPath).isDirectory()) {
    const indexFile = isExistingFileInsideRoot(path.join(directPath, 'index.html'));
    if (indexFile) {return indexFile;}
    const drivingFile = isExistingFileInsideRoot(path.join(directPath, 'Driving.html'));
    if (drivingFile) {return drivingFile;}
  }

  const trafficBase = path.resolve(ROOT_DIR, 'Traffic');
  const trafficSubPath = path.resolve(trafficBase, safeRel);
  if (trafficSubPath.startsWith(trafficBase + path.sep)) {
    const tfFile = isExistingFileInsideRoot(trafficSubPath);
    if (tfFile) {return tfFile;}
    const tfHtml = isExistingFileInsideRoot(trafficSubPath + '.html');
    if (tfHtml) {return tfHtml;}
  }

  return null;
}

function setSecurityHeaders(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');

  const origin = req.headers.origin;
  if (origin && /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Vary', 'Origin');
  }
}

const server = http.createServer((req, res) => {
  setSecurityHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Allow': 'GET, HEAD, OPTIONS', 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  const clean = decodeUrlPath(req.url);
  if (clean) {
    const normalized = clean === '/' ? '/' : clean.replace(/\/+$/, '');
    const redirectTarget = REDIRECTS[normalized];
    if (redirectTarget) {
      res.writeHead(308, { Location: redirectTarget });
      res.end();
      return;
    }
  }

  const filePath = resolvePath(req.url);

  if (!filePath) {
    const notFoundPage = isExistingFileInsideRoot(path.join(ROOT_DIR, '404.html'));
    if (notFoundPage) {
      const stat404 = fs.statSync(notFoundPage);
      res.writeHead(404, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': stat404.size,
        'Cache-Control': 'no-cache'
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(notFoundPage).on('error', () => res.destroy()).pipe(res);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!DOCTYPE html><html><head><title>404 Not Found</title></head><body><h1>404 Not Found</h1></body></html>');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  const stat = fs.statSync(filePath);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache'
  });

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  fs.createReadStream(filePath).on('error', () => res.destroy()).pipe(res);
});

server.listen(PORT, HOST, () => {
  const displayHost = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log('====================================================');
  console.log('Class Of Learners Local Server Active!');
  console.log(` Home:                 http://${displayHost}:${PORT}/`);
  console.log(` 3D HQ & Tuning Hub:   http://${displayHost}:${PORT}/hub`);
  console.log(` 3D Driving Simulator: http://${displayHost}:${PORT}/Traffic/Driving.html`);
  console.log(` Classic Home:         http://${displayHost}:${PORT}/home`);
  console.log('====================================================');
});
