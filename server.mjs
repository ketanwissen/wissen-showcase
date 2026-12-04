// WISSEN Showcase - a frontend-only demo site, served by Node's built-in http module (no npm dependencies).
//   GET /healthz   liveness / smoke test: {"status":"ok"}
//   GET /version   what is running: app, version, git commit (set by the CI)
//   everything else: static files from ./public (unknown paths -> index.html)
// No external fonts, scripts or CDNs: the demo host only reaches allow-listed domains.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT || 8080);
const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const STARTED = new Date().toISOString();
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
};
const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

const json = (res, status, body) => {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'method not allowed' });
    if (url.pathname === '/healthz') return json(res, 200, { status: 'ok', startedAt: STARTED });
    if (url.pathname === '/version') {
      return json(res, 200, {
        app: 'wissen-showcase',
        version: process.env.APP_VERSION || 'dev',
        commit: process.env.GIT_REVISION || 'unknown',
        startedAt: STARTED,
      });
    }
    const file = path.normalize(path.join(PUBLIC, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname)));
    const safe = file.startsWith(PUBLIC + path.sep) && (await stat(file).then(s => s.isFile(), () => false));
    const target = safe ? file : path.join(PUBLIC, 'index.html');
    const ext = path.extname(target);
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': TYPES[ext] ?? 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    res.end(req.method === 'HEAD' ? undefined : await readFile(target));
  } catch (e) {
    console.error(e);
    json(res, 500, { error: 'internal error' });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => console.log(`wissen-showcase listening on ${PORT}`));
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
}
