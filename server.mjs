// WISSEN Showcase - a frontend-only demo site, served by Node's built-in http module (no npm dependencies).
//   GET /healthz   liveness / smoke test: {"status":"ok"}
//   GET /version   what is running: app, version, git commit (set by the CI)
//   GET /api/environment  what the platform connected this app to (from wissen.yaml env) + where it runs.
//                  Names and IDs only - secret values (keys, passwords) are NEVER returned; a secret REFERENCE
//                  (e.g. DB_SECRET_ARN) is reported as set / not set.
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
  '.png': 'image/png',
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

// The infrastructure a wissen.yaml can connect (env names the platform injects -> card on the page)
const CONNECTIONS = [
  { id: 'network', title: 'Private network', env: 'NETWORK_ID', detail: 'App and data subnets; outbound internet only to allow-listed domains' },
  { id: 'database', title: 'PostgreSQL database', env: 'DB_HOST', extra: ['DB_NAME'], secretRef: 'DB_SECRET_ARN', detail: 'Encrypted, private, password managed by Secrets Manager' },
  { id: 'storage', title: 'Object storage (S3)', env: 'APP_BUCKET_NAME', detail: 'Private, versioned, own KMS key, lifecycle rules' },
  { id: 'events', title: 'Event table (DynamoDB)', env: 'EVENTS_TABLE', extra: ['EVENTS_STREAM_ARN'], detail: 'On-demand, point-in-time recovery, change stream' },
  { id: 'config', title: 'App settings (Parameter Store)', env: 'CONFIG_PATH', detail: 'Non-secret settings under one path' },
];
const NEVER = /SECRET_ACCESS_KEY|ACCESS_KEY_ID|PASSWORD|TOKEN|PRIVATE_KEY/i;

async function cgroup(file) {
  return readFile(`/sys/fs/cgroup/${file}`, 'utf8').then(t => t.trim(), () => undefined);
}

/** CPU / memory limits the platform set (cgroup v2), when the app runs in a container. */
async function limits() {
  const cpu = await cgroup('cpu.max'); // "100000 100000" = 1 CPU, "max 100000" = unlimited
  const mem = await cgroup('memory.max');
  const out = {};
  if (cpu && !cpu.startsWith('max')) {
    const [quota, period] = cpu.split(' ').map(Number);
    if (quota > 0 && period > 0) out.cpu = `${Math.round((quota / period) * 1000)}m`;
  }
  if (mem && mem !== 'max' && Number(mem) > 0) out.memory = `${Math.round(Number(mem) / 1048576)} MiB`;
  return out;
}

export async function environment(env = process.env) {
  const value = name => (name && !NEVER.test(name) && env[name] ? String(env[name]).slice(0, 300) : undefined);
  return {
    app: 'wissen-showcase',
    runtime: {
      host: env.HOSTNAME || 'local',
      platform: env.KUBERNETES_SERVICE_HOST ? 'Kubernetes (OpenChoreo)' : 'Container',
      cloud: env.AWS_ENDPOINT_URL ? 'Local fake AWS (Moto)' : env.AWS_REGION ? `AWS ${env.AWS_REGION}` : 'not connected',
      limits: await limits(),
    },
    connections: CONNECTIONS.map(c => ({
      id: c.id,
      title: c.title,
      detail: c.detail,
      connected: !!value(c.env),
      values: Object.fromEntries([c.env, ...(c.extra ?? [])].map(n => [n, value(n)]).filter(([, v]) => v !== undefined)),
      ...(c.secretRef ? { secretReference: { name: c.secretRef, set: !!env[c.secretRef] } } : {}),
    })),
  };
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'method not allowed' });
    if (url.pathname === '/healthz') return json(res, 200, { status: 'ok', startedAt: STARTED });
    if (url.pathname === '/api/environment') return json(res, 200, await environment());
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
