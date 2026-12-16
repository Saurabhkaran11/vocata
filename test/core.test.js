const test = require('node:test');
const assert = require('node:assert/strict');
const { parseJSON, cleanProfiles, alignScores, alignDossiers, createRateLimiter, safeEqual, validateQuery, signToken, verifyToken, tokenId } = require('../lib/core');

test('approval tokens survive a round trip and reject tampering, other secrets and expiry', () => {
  let t = 1000;
  const now = () => t;
  const plan = { provider: 'acme', input: { title: 'Nurse', limit: 8 } };
  const token = signToken({ query: 'nurses', plan }, 'secret-a', 5000, now);
  assert.deepEqual(verifyToken(token, 'secret-a', now).plan, plan);
  assert.equal(verifyToken(token, 'secret-b', now), null);
  const [body, mac] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ query: 'nurses', plan: { ...plan, input: { limit: 9999 } }, exp: 9e15 })).toString('base64url');
  assert.equal(verifyToken(`${forged}.${mac}`, 'secret-a', now), null);
  assert.equal(verifyToken(`${body}.${mac}.x`, 'secret-a', now), null);
  for (const bad of ['', 'abc', '.', null, undefined, 42, {}]) assert.equal(verifyToken(bad, 'secret-a', now), null);
  t = 7000;
  assert.equal(verifyToken(token, 'secret-a', now), null);
  assert.match(tokenId(token), /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.equal(tokenId(token), tokenId(token));
  assert.notEqual(tokenId(token), tokenId(token + 'x'));
});

test('parseJSON reads fenced, prefixed and array replies', () => {
  assert.deepEqual(parseJSON('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseJSON('Here you go: {"a":{"b":[1,2]}} thanks'), { a: { b: [1, 2] } });
  assert.deepEqual(parseJSON('[{"id":"s1"}]'), [{ id: 's1' }]);
  assert.throws(() => parseJSON('no json here'), /no JSON/);
  assert.throws(() => parseJSON('{"a":'), /JSON/);
});

test('cleanProfiles bounds every field and drops unsafe links', () => {
  const out = cleanProfiles([
    { id: 's1', name: '  Ada  ', title: 'Nurse', skills: ['a', '', null, 'b', 'c', 'd', 'e', 'f', 'g'], years_experience: '7', profile_url: 'javascript:alert(1)', sample: true, extra: '<script>' },
    null, 'junk',
    { name: '', years_experience: null, skills: 'not-a-list', profile_url: 'https://example.com/p' },
  ]);
  assert.equal(out.length, 2);
  assert.equal(out[0].name, 'Ada');
  assert.equal(out[0].years_experience, 7);
  assert.equal(out[0].skills.length, 6);
  assert.equal(out[0].profile_url, null);
  assert.equal('extra' in out[0], false);
  assert.equal(out[1].name, 'Name not provided');
  assert.equal(out[1].years_experience, null);
  assert.deepEqual(out[1].skills, []);
  assert.equal(out[1].profile_url, 'https://example.com/p');
  assert.equal(cleanProfiles(Array.from({ length: 30 }, (_, i) => ({ name: 'P' + i }))).length, 10);
  assert.deepEqual(cleanProfiles('nope'), []);
});

test('alignScores returns exactly one verdict per profile, in order', () => {
  const profiles = [{ id: 's1' }, { id: 's2' }, { id: 's3' }, { id: 's4' }];
  const out = alignScores(profiles, [
    { id: 'S2 ', score: 140, verdict: 'strong', evidence: ['x', 'y', 'z', 'w'] },
    { id: 's1', score: '62', verdict: 'maybe' },
    { id: 's9', score: 99, verdict: 'strong' },
    { id: 's4', score: -5, verdict: 'no_match', flag: 'Adjacent title' },
  ]);
  assert.deepEqual(out.map(r => r.id), ['s1', 's2', 's3', 's4']);
  assert.deepEqual(out.map(r => r.verdict), ['possible', 'strong', 'unverified', 'no_match']);
  assert.deepEqual(out.map(r => r.score), [62, 100, null, 0]);
  assert.equal(out[1].evidence.length, 3);
  assert.equal(alignScores(profiles, null).every(r => r.verdict === 'unverified'), true);
});

test('alignDossiers keeps only known profiles that have a summary', () => {
  const out = alignDossiers([{ id: 's1' }, { id: 's2' }], [{ id: 's2', summary: 'B', outreach: 'Hi' }, { id: 's7', summary: 'ghost' }, { id: 's1', summary: '' }]);
  assert.deepEqual(out, [{ id: 's2', summary: 'B', outreach: 'Hi' }]);
});

test('rate limiter blocks after max and recovers after the window', () => {
  let t = 0;
  const lim = createRateLimiter({ max: 2, windowMs: 1000, now: () => t });
  assert.equal(lim.take('a').ok, true);
  assert.equal(lim.take('a').ok, true);
  const blocked = lim.take('a');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.retryAfterMs, 1000);
  assert.equal(lim.take('b').ok, true);
  t = 1000;
  assert.equal(lim.take('a').ok, true);
  t = 5000; lim.sweep();
  assert.equal(lim.size(), 0);
});

test('safeEqual and validateQuery', () => {
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(safeEqual(undefined, 'abc'), false);
  assert.equal(validateQuery('  tax   attorneys in Chicago ').query, 'tax attorneys in Chicago');
  assert.ok(validateQuery('').error);
  assert.ok(validateQuery('x'.repeat(501)).error);
});
