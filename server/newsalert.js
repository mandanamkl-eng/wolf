'use strict';
// WOLF instant news + big-move alerts (owner, 17 Dec 2026). Runs on the always-on server next to relay.js.
// "As soon as there is news on a stock or coin, tell me - fresh (under a minute), not hours old."
//
// What it does (information only, never a BUY):
//   1) NEWS  - new headline for a watched symbol, sent only if it is younger than NEWS_MAX_AGE seconds.
//   2) MOVE  - watched stock is up >= 5% / >= 10% (or down <= -7%) vs the last close with heavy volume, once per level per day;
//              watched coin moves >= 4% in 60 minutes. Each alert carries the newest headline (if any) and tested stats.
// News sources (each one optional, switched on by its key):
//   - Alpaca news websocket (free, same keys as relay.js)               ALPACA_KEY_ID / ALPACA_SECRET_KEY
//   - Press wires RSS: PR Newswire, GlobeNewswire, Business Wire (free) WIRES=0 turns off
//   - Benzinga news via Massive (paid ~$99/mo)                          MASSIVE_KEY
//   - SEC EDGAR 8-K filings (free; SEC requires a contact in User-Agent) SEC_UA="WOLF Trade you@example.com"
// Push: ntfy topic (instant)       NTFY_TOPIC
//       app Web Push via GitHub     GH_DISPATCH_TOKEN (starts workflow newspush.yml, ~20-40 s)
// This file holds NO model formulas.
const fs = require('fs');
const { WebSocket } = require('ws');

const ENV = process.env;
const KEY = ENV.ALPACA_KEY_ID || '', SEC = ENV.ALPACA_SECRET_KEY || '';
const MAX_AGE = +(ENV.NEWS_MAX_AGE || 90);            // seconds: older headlines are not pushed
const STATE = ENV.NEWS_STATE || '/var/lib/wolf/news.json';
const REPO = ENV.GH_REPO || 'mandanamkl-eng/wolf';
const APP = 'https://mandanamkl-eng.github.io/wolf/trade/';
const DISC = 'Not financial advice. Every trade has risk; figures are estimates.';
// AI funnel (owner 17 Dec): chips, memory, equipment, networking, power/cooling, AI cloud + leaders, and the main coins.
const AI = (ENV.NEWS_SYMS || 'NVDA AMD AVGO MU SNDK WDC STX CBRS LRCX AMAT KLAC ASML TSM ARM MRVL ALAB CRDO COHR ANET SMCI DELL ' +
  'VRT GEV CEG VST ETN PWR TLN OKLO SMR NBIS CRWV IREN ORCL PLTR MSFT GOOGL META AMZN INTC QCOM MPWR TSLA AAPL SMH SOXX QQQ')
  .split(/[\s,]+/).filter(Boolean);
const COINS = (ENV.NEWS_COINS || 'BTC ETH SOL XRP DOGE').split(/[\s,]+/).filter(Boolean);
const WATCH = new Set([...AI, ...COINS]);
// company names for press releases that carry no ticker
const NAMES = { NVDA: 'nvidia', AMD: 'advanced micro devices', AVGO: 'broadcom', MU: 'micron', SNDK: 'sandisk', WDC: 'western digital',
  STX: 'seagate', CBRS: 'cerebras', LRCX: 'lam research', AMAT: 'applied materials', KLAC: 'kla corp', ASML: 'asml', TSM: 'tsmc',
  ARM: 'arm holdings', MRVL: 'marvell', ALAB: 'astera labs', CRDO: 'credo technology', COHR: 'coherent corp', ANET: 'arista networks',
  SMCI: 'super micro computer', DELL: 'dell technologies', VRT: 'vertiv', GEV: 'ge vernova', CEG: 'constellation energy', VST: 'vistra',
  ETN: 'eaton', PWR: 'quanta services', TLN: 'talen energy', OKLO: 'oklo', SMR: 'nuscale', NBIS: 'nebius', CRWV: 'coreweave',
  IREN: 'iren limited', ORCL: 'oracle', PLTR: 'palantir', MPWR: 'monolithic power', QCOM: 'qualcomm', INTC: 'intel' };
// headline words that can move a stock (company news is pushed only if one of these is in the headline)
const STRONG = /\b(upgrade[sd]?|downgrade[sd]?|price target|initiat\w* (coverage|at)|acqui(re|res|red|sition)|merger|buyout|takeover|guidance|outlook|forecast|raises|cuts|earnings|results|revenue|beats?|miss(es|ed)?|offering|convertible|contract|orders?|deal|agreement|\$\d|billion|exports?|ban|sanctions?|tariffs?|China|probe|investigation|DOJ|FTC|antitrust|recall|halt\w*|CEO|resigns?|layoffs?|split|buyback|repurchase|FDA|approval|bankrupt\w*|default|hack\w*|outage|(partner\w*|deal|supply) with (Nvidia|NVIDIA|Microsoft|OpenAI|Google|Alphabet|Amazon|AWS|Meta|Apple|Oracle|Anthropic|Tesla|AMD|Broadcom|TSMC|xAI))\b/i;
// routine items that never move a stock
const NOISE = /(shareholder notice|class action|investors (who|with) (lost|substantial)|law (firm|offices)|reminds investors|lead plaintiff|securities fraud lawsuit|investigation on behalf|holdings notification|voting rights|market growth|market (size|report|forecast)|showcases?)|\b(to (present|participate|host|attend)|participation in|investor conferences?|fireside chat|inducement grants?|webcast|annual meeting|proxy|schedules? (its )?(earnings|conference call)|to report .* results on|declares (quarterly|regular) dividend|form 4|13g|13d\/a|s-8)\b/i;
// test results shown inside the alerts (computed 17 Dec 2026 on our data; see research REPORT in project files)
const ST_NEWS = 'Past test (2026, 50 AI names): buying 2 min after a free-feed headline averaged ~0 after cost. Info only - check the price first.';
const ST_DROP = 'Past test (2026, 50 AI names): news + 2% drop in 5 min -> stock fell another 1.1% by close and 3.8% in 3 days (n=80); a 2% drop without news fell only 0.2% by close.';
const ST_MOVE = { 5: 'AI names +5% & vol 2x (2010-26, n=1373): next 3 days avg +0.3%, up 51% = coin flip.',
  10: 'AI names +10% & vol 3x (2010-26, n=292): next 3 days avg +1.3%, up 56%, 12/17 years positive.',
  '-7': 'AI names -7% day: watch only, no tested rebound rule for the same day.' };

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
let st = { seen: {}, fired: {}, last: {}, sent: [] };
try { st = { ...st, ...JSON.parse(fs.readFileSync(STATE, 'utf8')) }; } catch (e) { }
const save = () => { try { fs.writeFileSync(STATE + '.tmp', JSON.stringify(st)); fs.renameSync(STATE + '.tmp', STATE); } catch (e) { log('state', e.message); } };
function prune() {
  const cut = Date.now() - 3 * 864e5;
  for (const k of Object.keys(st.seen)) if (st.seen[k] < cut) delete st.seen[k];
  for (const k of Object.keys(st.fired)) if (st.fired[k] < cut) delete st.fired[k];
  st.sent = st.sent.filter(t => t > Date.now() - 36e5);
}
const lastNews = new Map();   // sym -> {h, t, src}

// ---------- push ----------
// a topic name nobody can guess: 22+ characters, letters/digits/-/_ only, and mixed enough that it is not a word or a repeated pattern
const ntfyStrong = t => /^[A-Za-z0-9_-]{22,64}$/.test(t) && new Set(t).size >= 10 && /[0-9]/.test(t) && /[A-Za-z]/.test(t);
async function push(title, body, sym, held = false, news = false) {
  // owner 18 Dec 2026: "phone notifications only for buy and sell for now; news only on the stock page and the News page".
  // So this service sends nothing to phones unless NEWS_PUSH=1 is set in /etc/wolf/wolf.env (it keeps logging what it would send).
  // A drop warning on a stock someone HOLDS counts as a sell alert: it goes only to the phones that hold it (held = true).
  // Owner chose (18 Dec card): important news comes as its OWN clearly marked 📰 NEWS push, at most a few a day (news = true).
  if (news) {
    const day = new Date().toISOString().slice(0, 10); st.nday = st.nday && st.nday.d === day ? st.nday : { d: day, n: 0 };
    if (st.nday.n >= +(ENV.NEWS_DAY_MAX || 6)) { log('news day cap, not pushed:', title); return; }
    st.nday.n++;
  } else if (!held && (ENV.NEWS_PUSH || '0') !== '1') { log('not pushed (owner: buy/sell + news only):', title); return; }
  // owner 18 Dec 2026: one short line per alert (title + one line); the app adds the disclaimer itself, ntfy gets it here
  body = body.replace(/\s+/g, ' ').trim().slice(0, 110);
  const nbody = body + '\n' + DISC;
  const url = APP + (sym ? '?s=' + encodeURIComponent(sym) : '');
  st.sent.push(Date.now());
  if (st.sent.filter(t => t > Date.now() - 36e5).length > +(ENV.NEWS_MAX_HOUR || 25)) { log('hour cap, skip', title); return; }
  log('PUSH', title, '|', body.split('\n')[0]);
  // owner 18 Dec 2026: phone pushes only for BUY/SELL for now. News/move alerts reach the phone again only with NEWS_PHONE=1.
  if (ENV.NEWS_PHONE !== '1' && !news && !held && (ENV.NEWS_PUSH || '0') !== '1') { save(); return; }   // 18 Dec card: 📰 NEWS + held drop warnings still go
  // Security review 3 (19 Dec 2026): ntfy.sh topics are PUBLIC: whoever knows the name reads everything sent to it, and taking a
  // phone's access back does not stop that. So ntfy is used only when the topic is a long random name nobody can guess (22+ letters
  // and digits, made by a generator) or when it is locked with an ntfy access token (NTFY_TOKEN). A short or word-like name is refused.
  // Only one short line is sent (the full text stays in the app).
  let topic = (ENV.NTFY_TOPIC || '').trim();
  const ntok = (ENV.NTFY_TOKEN || '').trim(), nurl = (ENV.NTFY_URL || 'https://ntfy.sh').replace(/\/+$/, '');
  if (topic && !ntok && !ntfyStrong(topic)) { if (!push.warned) { push.warned = 1; log('ntfy OFF: the topic name is short or guessable. Use a long random name (see DEPLOY-STEPS).'); } topic = ''; }
  if (topic && !held) {
    try {
      const q = new URLSearchParams({ title, priority: '5', click: url, tags: 'zap' });
      const r = await fetch(`${nurl}/${encodeURIComponent(topic)}?${q}`, { method: 'POST', body: nbody, headers: ntok ? { Authorization: 'Bearer ' + ntok } : {}, signal: AbortSignal.timeout(10000) });
      if (!r.ok) log('ntfy', r.status);
    } catch (e) { log('ntfy', e.message); }
  }
  const gh = (ENV.GH_DISPATCH_TOKEN || '').trim();
  if (gh) {
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/newspush.yml/dispatches`, {
        method: 'POST', signal: AbortSignal.timeout(15000),
        headers: { Authorization: 'Bearer ' + gh, Accept: 'application/vnd.github+json', 'User-Agent': 'wolf-server' },
        body: JSON.stringify({ ref: 'main', inputs: { title: title.slice(0, 120), body: body, sym: sym || '', ntfy: topic || held ? '0' : '1', held: held ? '1' : '0' } }) });
      if (r.status !== 204) log('dispatch', r.status);
    } catch (e) { log('dispatch', e.message); }
  }
  save();
}

// ---------- news ----------
const ageS = t => (Date.now() - t) / 1000;
const hm = t => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Europe/Oslo', hour: '2-digit', minute: '2-digit', second: '2-digit' });
async function onNews({ id, h, t, syms, src, link }) {
  if (!h || !t) return;
  const k = (src + ':' + (id || h)).slice(0, 200);
  if (st.seen[k]) return; st.seen[k] = Date.now();
  const mine = [...new Set(syms.map(s => s.toUpperCase().replace(/USD$/, '').replace(/-USD$/, '')))].filter(s => WATCH.has(s));
  if (!mine.length) return onMacro({ h, t, src });
  for (const s of mine) lastNews.set(s, { h, t, src });
  const age = ageS(t);
  if (age > MAX_AGE || age < -300) return;        // stale (or clock nonsense): keep for move alerts only
  if (NOISE.test(h) || !STRONG.test(h)) return;   // owner 18 Dec 2026: only news that can move a stock, not company PR
  const sym = mine[0];
  const key = 'n:' + sym; if (st.fired[key] && Date.now() - st.fired[key] < 5 * 60e3 && st.last[sym] === h) return;
  st.fired[key] = Date.now(); st.last[sym] = h;
  const p = quote.get(sym);
  const pl = p && p.pc ? ` ${p.p >= p.pc ? '+' : ''}${(100 * (p.p / p.pc - 1)).toFixed(1)}%` : '';
  await push(`📰 NEWS · ${mine.slice(0, 3).join(' ')}${pl}`, h, sym, false, true);
}

// big-picture news with no single company (owner 17 Dec: US-China, Iran/Hormuz, White House ... move the whole AI group)
const MACRO = /\b(China|Chinese|Beijing|Xi|Taiwan|export (controls?|curbs|rules|licen[cs]es?)|chip (ban|exports?)|Lutnick|Commerce Department|White House|Trump|tariffs?|sanctions?|Iran|Hormuz|Israel|OPEC|oil (surges?|jumps?|spikes?)|Fed(eral Reserve)?|Powell|rate (hike|cut)|CPI (report|data|rose|fell|jump\w*|cool\w*|hot)|consumer prices|inflation (report|data)|jobs report|payrolls|recession|war|ceasefire|missile|strike on)\b/i;
async function onMacro({ h, t, src }) {
  if (!MACRO.test(h) || NOISE.test(h)) return;
  const age = ageS(t); if (age > MAX_AGE || age < -300) return;
  if (st.fired.macro && Date.now() - st.fired.macro < 10 * 60e3) return;   // max one macro alert per 10 min
  st.fired.macro = Date.now();
  const q = s => { const x = quote.get(s); return x && x.pc ? `${s} ${x.p >= x.pc ? '+' : ''}${(100 * (x.p / x.pc - 1)).toFixed(1)}%` : ''; };
  const m = ['SMH', 'QQQ', 'NVDA', 'MU'].map(q).filter(Boolean).join(' · ');
  const sq = quote.get('SMH'), sl = sq && sq.pc ? ` · SMH ${sq.p >= sq.pc ? '+' : ''}${(100 * (sq.p / sq.pc - 1)).toFixed(1)}%` : '';
  await push(`🌍 NEWS · World${sl}`, h, 'SMH', false, true);
}

// (a) Alpaca news websocket
let nws = null, ntries = 0;
function alpacaNews() {
  if (!KEY || !SEC) { log('alpaca news: no keys'); return; }
  nws = new WebSocket('wss://stream.data.alpaca.markets/v1beta1/news');
  nws.on('message', b => {
    let a; try { a = JSON.parse(b); } catch (e) { return; }
    for (const m of [].concat(a)) {
      if (m.T === 'success' && m.msg === 'connected') nws.send(JSON.stringify({ action: 'auth', key: KEY, secret: SEC }));
      else if (m.T === 'success' && m.msg === 'authenticated') { ntries = 0; log('alpaca news on'); nws.send(JSON.stringify({ action: 'subscribe', news: ['*'] })); }
      else if (m.T === 'n') onNews({ id: m.id, h: m.headline, t: Date.parse(m.created_at), syms: m.symbols || [], src: m.source || 'alpaca', link: m.url }).catch(e => log('news', e.message));
      else if (m.T === 'error') log('alpaca news error', m.code, m.msg);
    }
  });
  nws.on('close', () => setTimeout(alpacaNews, Math.min(120000, 2000 * 2 ** ntries++)));
  nws.on('error', e => log('alpaca news', e.message));
}

// (b) press wires RSS
const WIRES = [
  ['PR Newswire', 'https://www.prnewswire.com/rss/news-releases-list.rss'],
  ['GlobeNewswire', 'https://www.globenewswire.com/RssFeed/orgclass/1/feedTitle/GlobeNewswire%20-%20News%20about%20Public%20Companies'],
  ['Business Wire', 'https://feed.businesswire.com/rss/home/?rss=G1QFDERJXkJeEFpRWQ=='],
];
const unx = s => String(s || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
function symsIn(text) {
  const out = new Set();
  for (const m of text.matchAll(/\((?:NASDAQ|Nasdaq|NYSE|NYSE American|Nasdaq GS|NASDAQ GS|NasdaqGS)\s*:\s*([A-Z.]{1,6})\)/g)) out.add(m[1]);
  const low = text.toLowerCase();
  for (const [s, n] of Object.entries(NAMES)) if (low.includes(n)) out.add(s);
  return [...out];
}
const wireFail = {};   // src -> {n, until}: a feed that blocks us (403/401/429) is paused for 6 hours after 3 tries, logged once
async function pollWire([src, url]) {
  const wf = wireFail[src] || (wireFail[src] = { n: 0, until: 0 });
  if (Date.now() < wf.until) return;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
      Accept: 'application/rss+xml, application/xml;q=0.9, */*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9' }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) {
      if (++wf.n >= 3 && [401, 403, 429].includes(r.status)) { wf.until = Date.now() + 6 * 36e5; wf.n = 0; log(src, r.status, '- blocked, paused 6 h'); }
      else if (wf.n === 1) log(src, r.status);
      return;
    }
    wf.n = 0;
    const x = await r.text();
    for (const it of x.split(/<item[\s>]/).slice(1)) {
      const g = tag => { const m = it.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`)); return m ? unx(m[1]) : ''; };
      const h = g('title'), d = g('description'), link = g('link') || g('guid');
      const t = Date.parse(g('pubDate') || g('dc:date') || g('updated'));
      const syms = symsIn(h + ' ' + d + ' ' + g('category'));
      if (syms.length) await onNews({ id: link || h, h, t, syms, src, link });
      else st.seen[(src + ':' + (link || h)).slice(0, 200)] = Date.now();
    }
  } catch (e) { log(src, e.message); }
}

// (c) Benzinga via Massive (paid)
let bzSince = new Date(Date.now() - 120e3).toISOString();
async function pollBenzinga() {
  const k = (ENV.MASSIVE_KEY || '').trim(); if (!k) return;
  try {
    const q = new URLSearchParams({ 'published.gt': bzSince, sort: 'published.asc', limit: '200' });
    const r = await fetch('https://api.massive.com/benzinga/v2/news?' + q, { headers: { Authorization: 'Bearer ' + k }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) { log('benzinga', r.status); return; }
    for (const a of (await r.json()).results || []) {
      if (a.published > bzSince) bzSince = a.published;
      await onNews({ id: a.benzinga_id || a.id || a.url, h: a.title, t: Date.parse(a.published), syms: a.tickers || [], src: 'Benzinga', link: a.url });
    }
  } catch (e) { log('benzinga', e.message); }
}

// (d) SEC EDGAR 8-K (needs a contact in User-Agent, owner's choice)
const CIK = new Map();   // cik -> sym
async function loadCik() {
  const ua = (ENV.SEC_UA || '').trim(); if (!ua) return;
  try {
    const j = await (await fetch('https://www.sec.gov/files/company_tickers.json', { headers: { 'User-Agent': ua }, signal: AbortSignal.timeout(20000) })).json();
    for (const v of Object.values(j)) if (WATCH.has(v.ticker)) CIK.set(String(v.cik_str), v.ticker);
  } catch (e) { log('sec cik', e.message); }
}
async function pollSec() {
  const ua = (ENV.SEC_UA || '').trim(); if (!ua || !CIK.size) return;
  try {
    const r = await fetch('https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&owner=include&count=40&output=atom', { headers: { 'User-Agent': ua }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) { log('sec', r.status); return; }
    for (const e of (await r.text()).split('<entry>').slice(1)) {
      const g = tag => { const m = e.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`)); return m ? unx(m[1]) : ''; };
      const cik = (g('title').match(/\((\d{4,10})\)/) || [])[1];
      const sym = cik && CIK.get(String(+cik)); if (!sym) continue;
      const items = (g('summary').match(/Item \d\.\d\d[^<]*/g) || []).join('; ').slice(0, 160);
      await onNews({ id: g('id'), h: `8-K filed: ${items || g('title')}`, t: Date.parse(g('updated')), syms: [sym], src: 'SEC EDGAR' });
    }
  } catch (e) { log('sec', e.message); }
}

// ---------- big moves ----------
const quote = new Map();   // sym -> {p, pc, v, pv}
const phist = new Map();   // sym -> [[ms, price]] last 6 min
const nyNow = () => { const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', year: 'numeric', month: '2-digit', day: '2-digit', hour12: false });
  const o = Object.fromEntries(f.formatToParts(new Date()).map(x => [x.type, x.value])); return { wd: o.weekday, hm: (+o.hour % 24) * 60 + +o.minute, day: `${o.year}-${o.month}-${o.day}` }; };
function volPace(hmin) {   // share of a normal day's volume done by this minute (U-shape, rough)
  if (hmin < 570) return 0.04; if (hmin >= 960) return 1;
  const x = (hmin - 570) / 390; return Math.min(1, 0.12 + 0.88 * (0.55 * x + 0.45 * x * x));
}
async function pollStocks() {
  const n = nyNow(); if (['Sat', 'Sun'].includes(n.wd) || n.hm < 240 || n.hm >= 1200 || !KEY) return;
  const stocks = AI.filter(s => !COINS.includes(s));
  for (let i = 0; i < stocks.length; i += 100) {
    try {
      const r = await fetch(`https://data.alpaca.markets/v2/stocks/snapshots?feed=${ENV.ALPACA_FEED || 'iex'}&symbols=${stocks.slice(i, i + 100).join(',')}`,
        { headers: { 'APCA-API-KEY-ID': KEY, 'APCA-API-SECRET-KEY': SEC }, signal: AbortSignal.timeout(12000) });
      if (!r.ok) { log('snap', r.status); continue; }
      const j = await r.json();
      for (const [s, x] of Object.entries(j)) {
        const lt = x.latestTrade || {}, db = x.dailyBar || {}, pb = x.prevDailyBar || {};
        const today = db.t && db.t.slice(0, 10) === n.day;
        const pc = today ? pb.c : db.c, v = today ? db.v : 0, pv = today ? pb.v : db.v;
        if (!(lt.p > 0 && pc > 0)) continue;
        quote.set(s, { p: lt.p, pc, v, pv });
        const hh = (phist.get(s) || []).filter(([t]) => t > Date.now() - 6 * 60e3); hh.push([Date.now(), lt.p]); phist.set(s, hh);
        const ln0 = lastNews.get(s);
        if (ln0 && Date.now() - ln0.t < 20 * 60e3 && hh.length > 3 && Date.now() - hh[0][0] > 4 * 60e3) {
          const top = Math.max(...hh.map(x => x[1])), dd = lt.p / top - 1;
          const key = `d:${s}:${n.day}:${ln0.t}`;
          if (dd <= -0.02 && !st.fired[key]) {
            st.fired[key] = Date.now();
            await push(`🔻 ${s} ${(100 * dd).toFixed(1)}% after news · you hold it`, ln0.h, s, true);
          }
        }
        const ch = lt.p / pc - 1, vr = pv ? v / (pv * volPace(n.hm)) : 0;
        const lvl = ch >= 0.10 && (vr >= 3 || n.hm < 570) ? 10 : ch >= 0.05 && (vr >= 2 || n.hm < 570) ? 5 : ch <= -0.07 ? -7 : 0;
        if (!lvl) continue;
        const key = `m:${s}:${n.day}:${lvl}`; if (st.fired[key]) continue;
        st.fired[key] = Date.now();
        const ln = lastNews.get(s), nl = ln && Date.now() - ln.t < 864e5 ? ln.h : 'No news found';
        const pre = n.hm < 570 ? ' premarket' : n.hm >= 960 ? ' after-hours' : '';
        await push(`⚡ ${s} ${ch >= 0 ? '+' : ''}${(100 * ch).toFixed(1)}%${pre}${vr ? ` · vol ${vr.toFixed(1)}x` : ''}`,
          nl, s);
      }
    } catch (e) { log('snap', e.message); }
  }
}
const coinHist = new Map();   // coin -> [[ms, price]]
async function pollCoins() {
  try {
    const syms = COINS.map(c => `"${c}USDT"`).join(',');
    const j = await (await fetch(`https://data-api.binance.vision/api/v3/ticker/price?symbols=[${syms}]`, { signal: AbortSignal.timeout(10000) })).json();
    const now = Date.now(), day = new Date().toISOString().slice(0, 10);
    for (const x of j) {
      const c = x.symbol.replace(/USDT$/, ''), p = +x.price; if (!(p > 0)) continue;
      const h = (coinHist.get(c) || []).filter(([t]) => t > now - 61 * 60e3); h.push([now, p]); coinHist.set(c, h);
      if (now - h[0][0] < 55 * 60e3) continue;
      const ch = p / h[0][1] - 1; if (Math.abs(ch) < 0.04) continue;
      const key = `c:${c}:${day}:${Math.sign(ch)}:${Math.floor(new Date().getUTCHours() / 6)}`; if (st.fired[key]) continue;
      st.fired[key] = now;
      const ln = lastNews.get(c), nl = ln && now - ln.t < 6 * 36e5 ? ln.h : 'No news found';
      await push(`⚡ ${c} ${ch >= 0 ? '+' : ''}${(100 * ch).toFixed(1)}% in 1 hour`, nl, c);
    }
  } catch (e) { log('coins', e.message); }
}

// ---------- start ----------
async function loop(fn, ms) { for (;;) { await fn().catch(e => log(e.message)); await new Promise(r => setTimeout(r, ms)); } }
if (require.main === module) {
  log('WOLF news start:', WATCH.size, 'symbols; sources: alpaca', !!KEY, 'wires', ENV.WIRES !== '0', 'benzinga', !!ENV.MASSIVE_KEY, 'sec', !!ENV.SEC_UA,
    '| push: ntfy', !!ENV.NTFY_TOPIC, 'app', !!ENV.GH_DISPATCH_TOKEN);
  alpacaNews();
  if (ENV.WIRES !== '0') WIRES.forEach((w, i) => setTimeout(() => loop(() => pollWire(w), 20000), i * 6000));
  loop(pollBenzinga, 5000);
  loadCik().then(() => loop(pollSec, 15000));
  setTimeout(() => loop(pollStocks, 20000), 5000);
  loop(pollCoins, 30000);
  setInterval(() => { prune(); save(); }, 60000);
}
module.exports = { symsIn, onNews, pollWire, pollStocks, NOISE, volPace, _st: () => st, _quote: quote };
