'use strict';
// WOLF market-hours scheduler (owner, 16 Dec 2026). GitHub's own cron is often 20-60 min late, so this small loop on the
// always-on server starts the existing GitHub workflows at the exact New York time instead (workflow_dispatch, ~10-30 s).
// It does not run or contain any model rules: the private engine still runs inside GitHub Actions, unchanged.
// The GitHub crons stay as a safety net; the engine de-duplicates every step, so a late extra run sends nothing twice.
const fs = require('fs');

const ENV = process.env;
const GH = ENV.GH_DISPATCH_TOKEN || '';               // fine-grained token: repo wolf only, "Actions: read and write"
const REPO = ENV.GH_REPO || 'mandanamkl-eng/wolf';
const DRY = ENV.SCHED_DRY_RUN === '1';
const STATE = ENV.SCHED_STATE || '/var/lib/wolf/sched.json';
const KEY = ENV.ALPACA_KEY_ID || '', SEC = ENV.ALPACA_SECRET_KEY || '';
const LIVE_KEEPALIVE = ENV.LIVE_KEEPALIVE !== '0';   // restart the wolf-live chain if it stopped during market hours
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// NYSE holidays + early closes, used only when the Alpaca calendar cannot be read
const HOLI = new Set(['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24']);
const EARLY = new Set(['2026-11-27', '2026-12-24', '2027-11-26']);   // 13:00 close

function ny(d = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false });
  const o = Object.fromEntries(f.formatToParts(d).map(x => [x.type, x.value]));
  return { day: `${o.year}-${o.month}-${o.day}`, wd: o.weekday, hm: (+o.hour % 24) * 60 + +o.minute };
}
function utc(d = new Date()) { return { day: d.toISOString().slice(0, 10), wd: d.getUTCDay(), hm: d.getUTCHours() * 60 + d.getUTCMinutes() }; }
const hm = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

let cal = {};   // day -> {open, close} minutes, from Alpaca
async function loadCalendar() {
  if (!KEY) return;
  try {
    const a = new Date(), b = new Date(Date.now() + 40 * 864e5);
    const r = await fetch(`https://paper-api.alpaca.markets/v2/calendar?start=${a.toISOString().slice(0, 10)}&end=${b.toISOString().slice(0, 10)}`,
      { headers: { 'APCA-API-KEY-ID': KEY, 'APCA-API-SECRET-KEY': SEC }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error('calendar ' + r.status);
    const j = await r.json(), c = {};
    for (const d of j) c[d.date] = { open: hm(d.open), close: hm(d.close) };
    if (Object.keys(c).length) { cal = c; log('calendar', Object.keys(c).length, 'days'); }
  } catch (e) { log('calendar fallback:', e.message); }
}
// today's session in New York, or null when the market is closed all day
function session(n) {
  if (cal[n.day]) return cal[n.day];
  if (Object.keys(cal).length && n.day <= Object.keys(cal).sort().pop()) return null;   // calendar covers today and has no entry
  if (['Sat', 'Sun'].includes(n.wd) || HOLI.has(n.day)) return null;
  return { open: hm('09:30'), close: EARLY.has(n.day) ? hm('13:00') : hm('16:00') };
}

// Jobs. "ny" times are New York clock (summer/winter time handled), "close-N" = N minutes before today's close.
// Times match the rules spec: plan 14:00 Oslo, reminder 21:00 Oslo, signals 21:30-21:55 Oslo (= 15:30-15:55 New York).
function jobsToday(now = new Date()) {
  const n = ny(now), s = session(n), u = utc(now), J = [];
  const add = (key, at, wf, mode, clock = 'ny') => J.push({ key: `${clock === 'ny' ? n.day : u.day}|${key}`, at, wf, mode, clock });
  if (s) {
    add('plan', hm('08:00'), 'models.yml', 'plan');
    if (s.close > hm('14:15')) { add('scan4h-1', hm('13:35'), 'models.yml', 'scan'); add('scan4h-2', hm('13:55'), 'models.yml', 'scan'); }
    add('remind', s.close - 60, 'models.yml', 'watch');           // engine sends the 21:00 Oslo reminder from a watch run
    add('scan-1', s.close - 30, 'models.yml', 'scan');
    add('scan-2', s.close - 20, 'models.yml', 'scan');
    add('scan-3', s.close - 8, 'models.yml', 'scan');
    for (let t = s.open + 5; t <= s.close + 5; t += 15) if (!J.some(j => Math.abs(j.at - t) < 5)) add('watch-' + t, t, 'models.yml', 'watch');
    if (['dry', 'live'].includes(ENV.DIPS)) {   // stock signals on live prices (dips.yml); off unless DIPS is set on this server
      add('dips-1', s.open - 10, 'dips.yml', ENV.DIPS);
      if (s.close > hm('14:15')) add('dips-2', hm('12:50'), 'dips.yml', ENV.DIPS);
      add('dips-3', s.close - 45, 'dips.yml', ENV.DIPS);   // safety net: waits in line, and takes over if an earlier run died
    }
    if (n.wd === 'Fri') add('week', s.close + 30, 'models.yml', 'week');
  }
  add('crypto', hm('00:10'), 'models.yml', 'crypto', 'utc');
  for (let h = 0; h < 24; h += 3) add('cwatch-' + h, h * 60 + 40, 'models.yml', 'watch', 'utc');
  return J;
}

let st = { fired: {} };
try { st = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) { }
const save = () => { try { fs.mkdirSync(require('path').dirname(STATE), { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(st)); } catch (e) { log('state', e.message); } };

async function gh(path, body) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
    method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${GH}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'wolf-sched' } });
  if (!r.ok) throw new Error(`${path} ${r.status} ${(await r.text()).slice(0, 160)}`);
  return r.status === 204 ? null : r.json();
}
async function dispatch(wf, inputs) {
  if (DRY || !GH) { log('[dry]', wf, JSON.stringify(inputs || {})); return; }
  await gh(`actions/workflows/${wf}/dispatches`, { ref: 'main', ...(inputs ? { inputs } : {}) });
  log('started', wf, JSON.stringify(inputs || {}));
}

async function tick() {
  const now = new Date(), n = ny(now), u = utc(now);
  for (const j of jobsToday(now)) {
    const cur = j.clock === 'ny' ? n.hm : u.hm;
    if (st.fired[j.key] || cur < j.at || cur >= j.at + 10) continue;   // fire once, within 10 min of its time
    try { await dispatch(j.wf, j.wf === 'dips.yml' ? { mode: j.mode } : { mode: j.mode, force: '0' }); st.fired[j.key] = Date.now(); st.last = { key: j.key, at: now.toISOString() }; save(); }
    catch (e) { log('dispatch failed', j.key, e.message); st.err = { key: j.key, msg: e.message, at: now.toISOString() }; save(); }
  }
  // keep the always-on wolf-live job alive in market hours (its own hourly cron is only a slow safety net)
  const s = session(n);
  if (LIVE_KEEPALIVE && GH && !DRY && s && n.hm >= s.open - 90 && n.hm <= s.close + 30 && n.hm % 10 === 0 && st.liveChk !== `${n.day}|${n.hm}`) {
    st.liveChk = `${n.day}|${n.hm}`;
    try {
      const busy = await Promise.all(['in_progress', 'queued'].map(x => gh(`actions/workflows/live.yml/runs?status=${x}&per_page=1`)));
      if (!busy.some(b => b && b.total_count > 0)) { await dispatch('live.yml'); st.liveRestart = now.toISOString(); save(); }
    } catch (e) { log('live check', e.message); }
  }
  // forget fired keys older than 3 days
  const old = Date.now() - 3 * 864e5; for (const k of Object.keys(st.fired)) if (st.fired[k] < old) delete st.fired[k];
}

if (require.main === module) {
  log(`scheduler for ${REPO}: ${GH ? (DRY ? 'DRY RUN' : 'live') : 'no GitHub token = dry run'}`);
  loadCalendar(); setInterval(loadCalendar, 6 * 3600e3);
  tick(); setInterval(tick, 20000);
}
module.exports = { jobsToday, session, ny };
