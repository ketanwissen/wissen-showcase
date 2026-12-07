// Live status: reads this site's own /healthz and /version (same origin - nothing external is called).
const $ = id => document.getElementById(id);

const since = iso => {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min ago`;
  return `${Math.floor(s / 86400)} days ago`;
};

const setHealth = (ok, text) => {
  const v = $('st-health');
  v.textContent = text;
  v.className = `value ${ok ? 'ok' : 'bad'}`;
  const pill = $('nav-status');
  pill.querySelector('.dot').className = `dot ${ok ? 'ok' : 'bad'}`;
  pill.querySelector('span:last-child').textContent = ok ? 'Live' : 'Unavailable';
};

async function refresh() {
  const t0 = performance.now();
  try {
    const [h, v] = await Promise.all([
      fetch('/healthz', { cache: 'no-store' }).then(r => r.json()),
      fetch('/version', { cache: 'no-store' }).then(r => r.json()),
    ]);
    const ms = Math.round(performance.now() - t0);
    setHealth(h.status === 'ok', h.status === 'ok' ? 'Healthy' : 'Degraded');
    $('st-version').textContent = v.version || 'dev';
    $('st-commit').textContent = (v.commit || 'unknown').slice(0, 12);
    $('st-uptime').textContent = since(h.startedAt || v.startedAt);
    $('st-latency').textContent = `${ms} ms`;
  } catch {
    setHealth(false, 'Unreachable');
  }
  $('st-host').textContent = location.host;
  $('hero-env').textContent = location.hostname;
}

// ---- connected infrastructure (GET /api/environment: names and IDs only, never secret values) -------------------
const ICONS = {
  network: '<path d="M12 3v6M5 21v-4h14v4M12 9a3 3 0 1 0 0-.01M5 17V13h14v4"/>',
  database: '<ellipse cx="12" cy="5" rx="7" ry="3"/><path d="M5 5v14c0 1.7 3.1 3 7 3s7-1.3 7-3V5M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
  storage: '<path d="M4 7l8-4 8 4-8 4-8-4zM4 12l8 4 8-4M4 17l8 4 8-4"/>',
  events: '<path d="M4 6h16M4 12h10M4 18h16M18 10l2 2-2 2"/>',
  config: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
};
const LABEL = {
  NETWORK_ID: 'Network', DB_HOST: 'Endpoint', DB_NAME: 'Database', APP_BUCKET_NAME: 'Bucket',
  EVENTS_TABLE: 'Table', EVENTS_STREAM_ARN: 'Change stream', CONFIG_PATH: 'Path',
};
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

function card(c) {
  const box = el('article', `infra-card ${c.connected ? 'on' : 'off'}`);
  const head = el('header');
  const ico = el('span', 'ico');
  ico.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[c.id] ?? ICONS.config}</svg>`; // fixed markup, no data
  head.append(ico, el('h3', '', c.title), el('span', `badge ${c.connected ? 'on' : 'off'}`, c.connected ? 'Connected' : 'Not connected'));
  box.append(head, el('p', '', c.detail));
  const kv = el('dl', 'kv');
  for (const [k, v] of Object.entries(c.values ?? {})) {
    const row = el('div');
    const dd = el('dd', '', v);
    dd.title = v;
    row.append(el('dt', '', LABEL[k] ?? k), dd);
    kv.append(row);
  }
  if (c.secretReference) {
    const row = el('div');
    row.append(el('dt', '', 'Password'), el('dd', 'ref', c.secretReference.set ? 'Secrets Manager reference' : 'not set'));
    kv.append(row);
  }
  if (kv.children.length) box.append(kv);
  return box;
}

async function loadEnvironment() {
  try {
    const env = await fetch('/api/environment', { cache: 'no-store' }).then(r => r.json());
    const grid = $('infra-grid');
    grid.replaceChildren(...env.connections.map(card));
    grid.setAttribute('aria-busy', 'false');
    const n = env.connections.filter(c => c.connected).length;
    const total = env.connections.length;
    $('infra-count').textContent = `${n} / ${total}`;
    $('infra-ring').style.strokeDasharray = `${Math.round((n / total) * 100)} 100`;
    $('hero-connected').textContent = `${n} of ${total} services`;
    $('hero-runtime').textContent = env.runtime.platform;
    $('hero-cloud').textContent = env.runtime.cloud;
    const l = env.runtime.limits ?? {};
    $('hero-size').textContent = l.cpu || l.memory ? [l.cpu && `${l.cpu} CPU`, l.memory].filter(Boolean).join(' · ') : 'platform default';
  } catch {
    $('infra-count').textContent = '–';
  }
}

refresh();
loadEnvironment();
setInterval(refresh, 15000);
