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
