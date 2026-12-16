const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EXAMPLES = ['Pediatric nurses in Toronto with 5+ years', 'Tax attorneys in Chicago who advise startups', 'Structural engineers in Dubai, high-rise experience', 'ML engineers with robotics experience in Bengaluru'];
const TONES = [['#E3EFEA', '#0E5A4B'], ['#F6ECD6', '#7A520B'], ['#E6E9F4', '#2E3F7A'], ['#F5E4E0', '#8A3226'], ['#ECE6F2', '#5A3A7A'], ['#E2EEF2', '#1F5A6B']];
let S = { agents: [], mode: 'sample', profiles: [], scores: {}, dossiers: {}, brief: null, filter: 'matches', busy: false, query: '', banner: null, sources: null, approval: null, runMeta: null, error: null, done: null };

let GATED = false;
fetch('/api/status').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(st => {
  S.agents = st.agents.map(a => ({ ...a, status: 'idle' })); S.mode = st.mode;
  GATED = st.gated;
  if (GATED) { $('#gate').hidden = false; $('#code').value = sessionStorage.getItem('vocata-code') || ''; }
  if (st.contact) { $('#cta').hidden = false; $('#cta-link').href = 'mailto:' + st.contact + '?subject=' + encodeURIComponent('Vocata access'); }
  if (!st.ready) { S.error = 'This deployment is not configured yet: its AI key is missing.'; render(); }
  $('#mode').classList.toggle('live', st.mode === 'live');
  $('#mode span').textContent = st.mode === 'live' ? 'Live data · Glasser' : 'Sample data mode';
  renderAgents();
}).catch(() => { $('#mode span').textContent = 'Server unreachable'; });
$('#chips').innerHTML = EXAMPLES.map(e => `<button class="chip" type="button">${esc(e)}</button>`).join('');
$('#chips').addEventListener('click', e => { if (e.target.matches('.chip') && !S.busy) { $('#q').value = e.target.textContent; run({ query: e.target.textContent }); } });
$('#form').addEventListener('submit', e => { e.preventDefault(); const q = $('#q').value.trim(); if (q && !S.busy) run({ query: q }); });

function renderAgents() {
  $('#agents').innerHTML = S.agents.map(a => `<div class="agent ${a.status}"><i class="pip"></i><div>
    <h4>${esc(a.name)}<span>${a.ms ? (a.ms / 1000).toFixed(1) + 's' : ''}</span></h4>
    <p class="${a.detail ? 'detail' : ''}">${esc(a.detail || a.role)}</p></div></div>`).join('');
}

async function run(body) {
  const resume = body.approve !== undefined;
  const headers = { 'Content-Type': 'application/json' };
  if (GATED) {
    const code = $('#code').value.trim();
    if (!code) { S.error = 'Enter your access code to search.'; S.brief = null; render(); $('#code').focus(); return; }
    sessionStorage.setItem('vocata-code', code); headers['x-access-code'] = code;
  }
  S = { ...S, busy: true, query: body.query ?? S.query, error: null, done: null, approval: null };
  if (!resume) { S.profiles = []; S.scores = {}; S.dossiers = {}; S.brief = null; S.banner = null; S.sources = null; S.runMeta = null; S.agents.forEach(a => Object.assign(a, { status: 'idle', detail: '', ms: 0 })); }
  $('#go').disabled = true; $('#go').textContent = 'Working…';
  renderAgents(); render();
  try {
    const res = await fetch('/api/search', { method: 'POST', headers, body: JSON.stringify(body) });
    if (!res.ok || !res.body) {
      const j = await res.json().catch(() => ({}));
      if (res.status === 401) sessionStorage.removeItem('vocata-code');
      throw new Error(j.error || `The server answered ${res.status}.`);
    }
    const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf('\n\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 2); if (line.startsWith('data: ')) { let ev = null; try { ev = JSON.parse(line.slice(6)); } catch { /* skip a malformed frame */ } if (ev) handle(ev); } }
    }
    if (!S.done && !S.approval && !S.error) S.error = 'The run ended before it finished. Please try again.';
  } catch (e) { S.error = e.message === 'Failed to fetch' ? 'Could not reach the server. Check that it is running.' : e.message; }
  S.busy = false; $('#go').disabled = false; $('#go').textContent = 'Find people';
  S.agents.forEach(a => { if (a.status === 'running') Object.assign(a, { status: 'error', detail: 'Stopped before finishing' }); });
  renderAgents(); render();
}

function handle(ev) {
  if (ev.type === 'agent') { const a = S.agents.find(x => x.id === ev.id); if (a) Object.assign(a, { status: ev.status, detail: ev.detail || a.detail, ms: ev.ms || a.ms }); renderAgents(); return; }
  if (ev.type === 'brief') S.brief = ev.brief;
  if (ev.type === 'sources') S.sources = ev;
  if (ev.type === 'profiles') { S.profiles = ev.profiles; S.runMeta = ev.runMeta; }
  if (ev.type === 'scores') ev.scores.forEach(s => S.scores[s.id] = s);
  if (ev.type === 'dossiers') ev.dossiers.forEach(d => S.dossiers[d.id] = d);
  if (ev.type === 'banner') S.banner = ev.url;
  if (ev.type === 'approval') S.approval = ev;
  if (ev.type === 'error') S.error = ev.message;
  if (ev.type === 'done') S.done = ev;
  render();
}

function initials(n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase(); }
function tone(n) { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TONES[h % TONES.length]; }
function ring(score, verdict) {
  if (score == null) return `<svg class="ring" viewBox="0 0 58 58" role="img" aria-label="Not assessed"><circle cx="29" cy="29" r="24" fill="none" stroke="#ECE8DF" stroke-width="5"/><text x="29" y="34" text-anchor="middle">–</text></svg>`;
  const c = 2 * Math.PI * 24, col = verdict === 'strong' ? '#0E5A4B' : verdict === 'possible' ? '#9A6A12' : '#9B3A2E';
  return `<svg class="ring" viewBox="0 0 58 58" role="img" aria-label="Fit score ${score} of 100"><circle cx="29" cy="29" r="24" fill="none" stroke="#ECE8DF" stroke-width="5"/>
    <circle cx="29" cy="29" r="24" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - score / 100)}" transform="rotate(-90 29 29)"/>
    <text x="29" y="34" text-anchor="middle">${score}</text></svg>`;
}
const VERDICT = { strong: 'Strong match', possible: 'Possible', no_match: 'Not a match', unverified: 'Not assessed' };

function card(p) {
  const s = S.scores[p.id], d = S.dossiers[p.id], [bg, fg] = tone(p.name);
  const meta = [p.location, p.years_experience != null ? `${p.years_experience} yrs experience` : null, ...(p.credentials || [])].filter(Boolean).join(' · ');
  return `<article class="person ${s ? s.verdict : ''}">
    <div class="avatar" style="background:${bg};color:${fg}" aria-hidden="true">${esc(initials(p.name))}</div>
    <div>
      <h3>${esc(p.name)} ${p.sample ? '<span class="badge">Sample</span>' : ''}</h3>
      <p class="role">${esc([p.title, p.company].filter(Boolean).join(' · '))}</p>
      <p class="meta">${esc(meta)}</p>
      ${d ? `<p class="summary">${esc(d.summary)}</p>` : (S.busy ? '<div class="skeleton" style="width:88%"></div><div class="skeleton" style="width:60%"></div>' : (p.headline ? `<p class="summary">${esc(p.headline)}</p>` : ''))}
      ${s ? `<ul class="evidence">${(s.evidence || []).map(e => `<li>${esc(e)}</li>`).join('')}${s.flag ? `<li class="flag">${esc(s.flag)}</li>` : ''}</ul>` : ''}
      <div class="skills">${(p.skills || []).slice(0, 5).map(k => `<span class="tag">${esc(k)}</span>`).join('')}</div>
      ${d && (!s || s.verdict !== 'no_match') ? `<details><summary>Outreach draft</summary><p class="outreach">${esc(d.outreach)}</p><button class="copy" data-copy="${esc(d.outreach)}">Copy message</button></details>` : ''}
      ${p.profile_url ? `<p class="meta"><a href="${esc(p.profile_url)}" target="_blank" rel="noopener">View profile</a> · via ${esc(p.source)}</p>` : ''}
    </div>
    <div class="fit">${s ? ring(s.score, s.verdict) + `<div class="verdict">${VERDICT[s.verdict] || ''}</div>` : (S.busy ? '<div class="skeleton" style="height:58px;width:58px;border-radius:50%;margin:0 auto"></div>' : '')}</div>
  </article>`;
}

function render() {
  const b = S.brief;
  if (!b && !S.error) { if (!S.busy) return; if (S.busy) $('#main').innerHTML = `<div class="cover"><div class="title"><small>Reading your request</small><h2>${esc(S.query)}</h2></div></div><div class="list"><div class="skeleton" style="height:90px"></div><div class="skeleton" style="height:90px"></div></div>`; return; }
  const scored = Object.keys(S.scores).length > 0;
  let people = S.profiles.slice().sort((x, y) => (S.scores[y.id]?.score ?? -1) - (S.scores[x.id]?.score ?? -1));
  const matches = people.filter(p => ['strong', 'possible'].includes(S.scores[p.id]?.verdict));
  const rejected = people.filter(p => S.scores[p.id]?.verdict === 'no_match').length;
  const shown = scored && S.filter === 'matches' ? matches : people;
  let h = '';
  if (b) {
    h += `<div class="cover" ${S.banner ? `style="background-image:url('${esc(S.banner)}')"` : ''}><div class="title"><small>Shortlist</small><h2>${esc(b.profession)}${b.location ? ' · ' + esc(b.location) : ''}</h2></div></div>`;
    h += `<div class="briefbar"><span class="tag k">${esc(b.profession)}</span>${[b.location, b.seniority, b.min_years ? b.min_years + '+ years' : null, b.industry].filter(Boolean).map(t => `<span class="tag">${esc(t)}</span>`).join('')}${(b.titles || []).slice(0, 4).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>`;
  }
  if (S.error) h += `<div class="notice err"><b>Something went wrong.</b> ${esc(S.error)}</div>`;
  if (S.approval) {
    const p = S.approval.plan;
    h += `<div class="approval"><h3>Approve this paid lookup</h3><p><b>${esc(p.provider_label)}</b> — ${esc(p.name)}. Price: ${esc(typeof p.price === 'string' ? p.price : JSON.stringify(p.price))}. Nothing is charged until you approve.</p><pre>${esc(JSON.stringify(p.input, null, 2))}</pre><button class="btn" id="approve">Approve and run</button></div>`;
  }
  if (S.profiles.length && S.profiles[0].sample) h += `<div class="notice"><b>Sample data.</b> These profiles are fictional, generated to demonstrate the workflow. Add a Glasser key to search real professional records.</div>`;
  if (S.runMeta) h += `<div class="notice" style="background:var(--green-soft);color:var(--green)"><b>Live run ${esc(S.runMeta.status)}.</b> Charged $${esc(S.runMeta.charge_usd ?? '—')}. ${S.runMeta.task_url ? `<a href="${esc(S.runMeta.task_url)}" target="_blank" rel="noopener">Open in Glasser</a>` : ''}</div>`;
  if (S.sources && S.sources.items?.length) h += `<div class="sources"><details><summary>Live sources Source Scout would use — ${S.sources.items.length} of ${S.sources.total.toLocaleString()} Glasser endpoints</summary><table>${S.sources.items.map(i => `<tr><td><b>${esc(i.provider_label)}</b><br>${esc(i.name)}</td><td>$${esc(i.price_usd)} / ${esc(i.price_unit)}</td></tr>`).join('')}</table></details></div>`;
  if (S.profiles.length) {
    h += `<div class="toolbar"><span class="count">${scored ? `<b>${matches.length}</b> of ${people.length} verified as ${esc(b.profession)} · ${rejected} rejected${S.done ? ` · ${(S.done.ms / 1000).toFixed(0)}s` : ''}` : `${people.length} profiles retrieved · verifying…`}</span>
      <span style="display:flex;gap:8px;align-items:center">${scored ? `<span class="seg"><button data-f="matches" class="${S.filter === 'matches' ? 'on' : ''}">Matches ${matches.length}</button><button data-f="all" class="${S.filter === 'all' ? 'on' : ''}">All ${people.length}</button></span>` : ''}<button class="btn ghost" id="csv">Export CSV</button></span></div>`;
    h += `<div class="list">${shown.length ? shown.map(card).join('') : `<div class="empty"><h3>No verified matches</h3><p>None of the ${people.length} profiles passed verification. Switch to All to see why.</p></div>`}</div>`;
  } else if (S.busy && b && !S.approval) h += `<div class="list"><div class="skeleton" style="height:110px"></div><div class="skeleton" style="height:110px"></div><div class="skeleton" style="height:110px"></div></div>`;
  if (S.profiles.length && scored) h += `<p class="disclaimer">Fit scores are automated judgements from profile data, not credential checks. Confirm licences and qualifications at the source.</p>`;
  $('#main').innerHTML = h;
}

$('#main').addEventListener('click', e => {
  const t = e.target;
  if (t.dataset.f) { S.filter = t.dataset.f; render(); }
  if (t.dataset.copy) { navigator.clipboard?.writeText(t.dataset.copy); t.textContent = 'Copied'; }
  if (t.id === 'approve' && !S.busy) run({ approve: S.approval.approvalId });
  if (t.id === 'csv') {
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Name', 'Title', 'Company', 'Location', 'Years', 'Fit score', 'Verdict', 'Summary', 'Outreach', 'Source']].concat(S.profiles.map(p => [p.name, p.title, p.company, p.location, p.years_experience, S.scores[p.id]?.score, S.scores[p.id]?.verdict, S.dossiers[p.id]?.summary, S.dossiers[p.id]?.outreach, p.source]));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = 'vocata-shortlist.csv'; a.click();
  }
});
