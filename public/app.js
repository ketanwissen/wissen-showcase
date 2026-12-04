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

refresh();
setInterval(refresh, 15000);
