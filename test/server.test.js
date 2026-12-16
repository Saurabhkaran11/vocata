// Boots the real server with no keys, so nothing here can reach a paid API.
process.env.VOCATA_SKIP_DOTENV = '1';
process.env.VOCATA_QUIET = '1';
process.env.RUNWARE_API_KEY = '';
process.env.GLASSER_API_KEY = '';
process.env.ACCESS_CODE = 'open-sesame';
process.env.RATE_LIMIT_MAX = '3';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../server');

let server, base;
test.before(async () => {
  server = createServer();
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => new Promise(r => server.close(r)));

const post = (body, headers = {}) => fetch(base + '/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

test('health, status and pages respond with security headers', async () => {
  assert.deepEqual(await (await fetch(base + '/healthz')).json(), { ok: true });
  const st = await (await fetch(base + '/api/status')).json();
  assert.equal(st.mode, 'sample');
  assert.equal(st.gated, true);
  assert.equal(st.ready, false);
  assert.equal(st.agents.length, 6);
  assert.equal(JSON.stringify(st).includes('open-sesame'), false);
  for (const p of ['/', '/privacy', '/terms', '/styles.css', '/app.js', '/site.js', '/favicon.svg', '/favicon.ico', '/robots.txt']) {
    const r = await fetch(base + p);
    assert.equal(r.status, 200, p);
    assert.match(r.headers.get('content-security-policy'), /script-src 'self'/);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  }
  const privacy = await (await fetch(base + '/privacy')).text();
  assert.equal(privacy.includes('{{CONTACT}}'), false);
});

test('unknown paths, dotfiles and traversal are refused', async () => {
  for (const p of ['/nope', '/.env', '/../server.js', '/%2e%2e/server.js', '/index.html', '/api/nope']) {
    const r = await fetch(base + p);
    assert.equal(r.status, 404, p);
    assert.equal((await r.text()).includes('RUNWARE'), false);
  }
  assert.equal((await fetch(base + '/api/search')).status, 405);
  assert.equal((await fetch(base + '/', { method: 'DELETE' })).status, 405);
});

test('search requires the access code, valid JSON, and is rate limited', async () => {
  assert.equal((await post({ query: 'nurses in Toronto' })).status, 401);
  assert.equal((await post({ query: 'nurses in Toronto' }, { 'x-access-code': 'wrong' })).status, 401);
  assert.equal((await post('query=nurses', { 'x-access-code': 'open-sesame', 'Content-Type': 'text/plain' })).status, 415);
  const ok = { 'x-access-code': 'open-sesame' };
  assert.equal((await post('{not json', ok)).status, 400);
  // With no AI key the stream opens and reports a clean error instead of calling out.
  const r = await post({ query: 'nurses in Toronto' }, ok);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/event-stream/);
  const text = await r.text();
  assert.match(text, /"type":"error"/);
  assert.match(text, /RUNWARE_API_KEY/);
  assert.equal((await post({ query: 'one more' }, ok)).status, 200);
  const limited = await post({ query: 'over the limit' }, ok);
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
});
