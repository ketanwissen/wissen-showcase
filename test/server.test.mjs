// Runs in the image build (npm test): the build fails if any of these fail.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../server.mjs';

await new Promise(r => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
after(() => server.close());

test('healthz answers ok (the platform smoke test)', async () => {
  const r = await fetch(`${base}/healthz`);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).status, 'ok');
});

test('version reports the app and commit', async () => {
  const v = await (await fetch(`${base}/version`)).json();
  assert.equal(v.app, 'wissen-showcase');
  assert.ok('commit' in v);
});

test('serves the page with security headers', async () => {
  const r = await fetch(`${base}/`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/html/);
  assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
  assert.match(await r.text(), /Wissen Showcase/);
});

test('unknown paths fall back to the page; path traversal does not escape public/', async () => {
  assert.match(await (await fetch(`${base}/no/such/page`)).text(), /Wissen Showcase/);
  const r = await fetch(`${base}/..%2fserver.mjs`);
  assert.doesNotMatch(await r.text(), /createServer/);
});

test('only GET and HEAD', async () => {
  assert.equal((await fetch(`${base}/healthz`, { method: 'POST' })).status, 405);
});

test('environment: reports the connected infrastructure - never a secret value', async () => {
  const { environment } = await import('../server.mjs');
  const env = await environment({
    NETWORK_ID: 'vpc-0abc', DB_HOST: 'db.local', DB_NAME: 'showcase', DB_SECRET_ARN: 'arn:aws:secretsmanager:x:1:secret:db',
    APP_BUCKET_NAME: 'wissen-showcase-files-dev', AWS_SECRET_ACCESS_KEY: 'do-not-leak', AWS_ACCESS_KEY_ID: 'AKIA-do-not-leak',
    AWS_ENDPOINT_URL: 'http://moto:5000',
  });
  const text = JSON.stringify(env);
  assert.doesNotMatch(text, /do-not-leak|secretsmanager/);
  const db = env.connections.find(c => c.id === 'database');
  assert.equal(db.connected, true);
  assert.deepEqual(db.values, { DB_HOST: 'db.local', DB_NAME: 'showcase' });
  assert.deepEqual(db.secretReference, { name: 'DB_SECRET_ARN', set: true });
  assert.equal(env.connections.find(c => c.id === 'events').connected, false);
  assert.equal(env.runtime.cloud, 'Local fake AWS (Moto)');
});

test('environment endpoint answers over HTTP', async () => {
  const r = await fetch(`${base}/api/environment`);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).app, 'wissen-showcase');
});

test('the page works under a path prefix (the platform serves it at /<app>-http/): no root-absolute asset or API URLs', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const js = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /(href|src)="\/[^/]/);
  assert.doesNotMatch(js, /fetch\('\//);
});
