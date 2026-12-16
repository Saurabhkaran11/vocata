// Pure helpers: no network, no globals. Everything here is unit-tested.
const crypto = require('crypto');

/** Pull the first JSON object or array out of a model reply. */
function parseJSON(text) {
  const t = String(text ?? '').replace(/```(?:json)?/gi, '').trim();
  const start = t.search(/[\[{]/);
  if (start < 0) throw new Error('Agent returned no JSON');
  const close = t[start] === '{' ? '}' : ']';
  const end = t.lastIndexOf(close);
  if (end <= start) throw new Error('Agent returned incomplete JSON');
  return JSON.parse(t.slice(start, end + 1));
}

const str = (v, max = 160) => (v == null ? null : String(v).trim().slice(0, max) || null);
const key = v => String(v ?? '').trim().toLowerCase();

/** Make every profile safe to render: fixed shape, bounded lengths, http(s) links only. */
function cleanProfiles(list, max = 10) {
  return (Array.isArray(list) ? list : []).filter(p => p && typeof p === 'object').slice(0, max).map((p, i) => {
    const years = p.years_experience;
    return {
      id: str(p.id, 40) || `p${i + 1}`,
      source: str(p.source, 60) || 'Unknown source',
      sample: Boolean(p.sample),
      name: str(p.name, 80) || 'Name not provided',
      title: str(p.title),
      company: str(p.company),
      location: str(p.location),
      headline: str(p.headline, 240),
      years_experience: years !== null && years !== '' && years !== undefined && Number.isFinite(Number(years)) ? Math.max(0, Math.min(70, Number(years))) : null,
      skills: (Array.isArray(p.skills) ? p.skills : []).map(x => str(x, 40)).filter(Boolean).slice(0, 6),
      credentials: (Array.isArray(p.credentials) ? p.credentials : []).map(x => str(x, 60)).filter(Boolean).slice(0, 3),
      profile_url: /^https?:\/\//i.test(p.profile_url || '') ? String(p.profile_url).slice(0, 500) : null,
    };
  });
}

/** One verdict per profile, in profile order, whatever the Verifier returned. */
function alignScores(profiles, results) {
  const byId = new Map((Array.isArray(results) ? results : []).filter(Boolean).map(r => [key(r.id), r]));
  return profiles.map(p => {
    const r = byId.get(key(p.id));
    if (!r) return { id: p.id, score: null, verdict: 'unverified', evidence: [], flag: 'The Verifier returned no assessment for this profile' };
    const score = Math.max(0, Math.min(100, Math.round(Number(r.score) || 0)));
    const verdict = ['strong', 'possible', 'no_match'].includes(r.verdict) ? r.verdict : (score >= 80 ? 'strong' : score >= 50 ? 'possible' : 'no_match');
    return { id: p.id, score, verdict, evidence: (Array.isArray(r.evidence) ? r.evidence : []).map(e => str(e, 120)).filter(Boolean).slice(0, 3), flag: str(r.flag, 140) };
  });
}

/** Keep only dossiers that belong to a known profile and have a summary. */
function alignDossiers(profiles, results) {
  const byId = new Map((Array.isArray(results) ? results : []).filter(Boolean).map(r => [key(r.id), r]));
  const out = [];
  for (const p of profiles) {
    const r = byId.get(key(p.id));
    if (r && str(r.summary)) out.push({ id: p.id, summary: str(r.summary, 320), outreach: str(r.outreach, 600) });
  }
  return out;
}

/** Fixed-window limiter. take(id) -> { ok, remaining, retryAfterMs }. */
function createRateLimiter({ max, windowMs, now = Date.now }) {
  const hits = new Map();
  return {
    take(id) {
      const t = now();
      let h = hits.get(id);
      if (!h || t >= h.reset) { h = { count: 0, reset: t + windowMs }; hits.set(id, h); }
      if (h.count >= max) return { ok: false, remaining: 0, retryAfterMs: h.reset - t };
      h.count++;
      return { ok: true, remaining: max - h.count, retryAfterMs: 0 };
    },
    sweep() { const t = now(); for (const [k, h] of hits) if (t >= h.reset) hits.delete(k); },
    size: () => hits.size,
  };
}

/** Constant-time string comparison. */
function safeEqual(a, b) {
  const x = crypto.createHash('sha256').update(String(a ?? '')).digest();
  const y = crypto.createHash('sha256').update(String(b ?? '')).digest();
  return crypto.timingSafeEqual(x, y);
}

function validateQuery(q) {
  const query = String(q ?? '').replace(/\s+/g, ' ').trim();
  if (query.length < 3) return { error: 'Describe who you are looking for.' };
  if (query.length > 500) return { error: 'Keep the request under 500 characters.' };
  return { query };
}

/** Sign a payload so the server can trust it when a browser hands it back. Signed, not encrypted: put nothing secret in it. */
function signToken(payload, secret, ttlMs, now = Date.now) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: now() + ttlMs })).toString('base64url');
  return `${body}.${crypto.createHmac('sha256', secret).update(body).digest('base64url')}`;
}

/** The payload of a token this server signed and that has not expired; otherwise null. */
function verifyToken(token, secret, now = Date.now) {
  const [body, mac, extra] = String(token ?? '').split('.');
  if (!body || !mac || extra !== undefined) return null;
  if (!safeEqual(mac, crypto.createHmac('sha256', secret).update(body).digest('base64url'))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return p && typeof p === 'object' && Number(p.exp) > now() ? p : null;
  } catch { return null; }
}

/** A stable UUID-shaped id for a token, so every retry of one approval carries the same Idempotency-Key. */
function tokenId(token) {
  const h = crypto.createHash('sha256').update(String(token)).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

module.exports = { parseJSON, str, cleanProfiles, alignScores, alignDossiers, createRateLimiter, safeEqual, validateQuery, signToken, verifyToken, tokenId };
