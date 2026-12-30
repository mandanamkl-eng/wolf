// WOLF Trade service worker: makes the app installable, lets it open at once from the phone itself, and offline with the last data.
// Speed (29 Dec 2026). Two kinds of files:
//   the app itself (page, scripts, styles, fonts, pictures): first from the phone. The page is then compared with the server in the background;
//     when it changed, ALL its files are fetched and swapped in together, so an old page never meets a new script. The page's own version check
//     (chkVer) reloads with ?v=<build>, and that address always goes to the network, so an update still arrives within the first seconds.
//   the data (WOLF server) and version.json: always the network first, the last copy only as the fallback, so live data always wins.
const C = 'wt-v253', HERE = './';
const FRESH = u => /[?&]v=\d+&r=/.test(String(u || ''));   // the address chkVer reloads to
// every file the page names is found in the page itself, so a new script needs no list here. Only the few files named by other files are listed.
const MORE = ['manifest.json', 'icon.png', 'icon180.png', 'past-trades.json', 'fonts/marcellus-latin.woff2', 'fonts/inter-latin.woff2', 'fonts/space-grotesk-latin.woff2'];
const parts = html => {
  const v = (/const BUILD='(\d+)'/.exec(html) || [])[1] || '', L = new Set(MORE);
  for (const m of html.matchAll(/<script src="([\w-]+\.js(?:\?v=\d+)?)"/g)) L.add(m[1]);
  for (const m of html.matchAll(/\.src='([\w-]+\.js)\?v='\+BUILD/g)) L.add(m[1] + '?v=' + v);
  if (L.has('moon.js?v=' + v)) L.add('moon.css?v=' + v);
  return [...L];
};
const mark = r => r.headers.get('etag') || r.headers.get('last-modified') || '';
// put a complete app in the cache: all files first, then the page, so a broken line half-way leaves the old app whole
async function takeApp(page) {
  const c = await caches.open(C), html = await page.clone().text(), L = parts(html);
  if (!/const BUILD='\d+'/.test(html)) return;   // not the app (an error page): keep what is there
  const got = await Promise.all(L.map(async f => { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(f); return [f, r] }));
  for (const [f, r] of got) await c.put(f, r);
  await c.put(HERE, page);
  const keep = new Set(L.map(f => new URL(f, self.registration.scope).href));
  for (const k of await c.keys()) if (/\.(js|css)(\?|$)/.test(k.url) && k.url.startsWith(self.registration.scope) && !keep.has(k.url)) await c.delete(k);
}
let looking = null;
const lookNew = () => looking || (looking = (async () => {
  try { const old = await (await caches.open(C)).match(HERE), r = await fetch(HERE, { cache: 'no-cache' }); if (r.ok && (!old || !mark(r) || mark(r) !== mark(old))) await takeApp(r) } catch (err) {} finally { looking = null }
})());
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil((async () => { try { const r = await fetch(HERE); if (r.ok) await takeApp(r) } catch (err) {} })()) });
self.addEventListener('activate', e => { e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== C && k !== 'wt-pend') await caches.delete(k); await self.clients.claim() })()) });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // the WOLF server's closed data (approved phones only) is kept too, so the app still opens offline with the last data
  const vault = u.origin === 'https://vps-ac631ce1.vps.ovh.net' && u.pathname.startsWith('/data/');
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !vault)) return;
  if (!vault && e.request.headers.has('Authorization')) return;   // per-user answers (account, rooms, gate) are never kept on the device
  const base = new URL(self.registration.scope).pathname, page = e.request.mode === 'navigate',
    app = !vault && (page ? u.pathname === base || u.pathname === base + 'index.html' : u.pathname.startsWith(base) && !u.pathname.includes('/data/') && /\.(js|css|woff2|png|svg)$/.test(u.pathname));
  e.respondWith((async () => {
    if (app && !FRESH(page ? u.search : e.request.referrer)) {
      const m = await (await caches.open(C)).match(page ? HERE : e.request);
      if (m) { if (page) e.waitUntil(lookNew()); return m }
    }
    try {
      const r = await fetch(e.request);
      if (r && r.ok && page && app) { const k = r.clone(); e.waitUntil(takeApp(k).catch(() => 0)) }
      else if (r && r.ok) { const c = await caches.open(C); c.put(e.request, r.clone()) }
      if (vault && r && r.status === 401) { const c = await caches.open(C); for (const k of await c.keys()) if (k.url.startsWith(u.origin + '/data/')) await c.delete(k) }   // access taken back: forget the data
      return r;
    } catch (err) {
      const m = await caches.match(e.request, { ignoreSearch: u.pathname.endsWith('.json') });
      // the last copy is marked: the app shows it as old data, and never takes it for the server's answer (29 Dec 2026)
      if (m && u.pathname.includes('/data/')) { const h = new Headers(m.headers); h.set('x-wolf-saved', '1'); return new Response(m.body, { status: m.status, headers: h }) }
      if (m) return m;
      // offline, a tapped alert (?buy=, ?radar=) or a ?v= reload is not in the cache under that address: open the app itself (code review 25 Dec 2026)
      if (page && app) { const h = await caches.match(HERE); if (h) return h }
      throw err;
    }
  })());
});
// Web-push handler. Phone-side settings (decisions 12 and 14, 15 Dec 2026) live in the 'wt-pend' cache, written by the app:
// priv = hide symbol and amounts on the lock screen; qh = quiet hours [from, to] in Oslo time (alerts arrive silently).
// Every alert received is noted ('last'), so the app can show when this phone last got one; the same alert twice replaces itself (tag).
const cfgGet = async () => { try { const r = await (await caches.open('wt-pend')).match('cfg'); return r ? await r.json() : {} } catch (err) { return {} } };
const note = async (k, v) => { try { const c = await caches.open('wt-pend'); await c.put(k, new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })) } catch (err) {} };
// Access must be currently confirmed before displaying sensitive push contents. Unknown != explicitly revoked.
const pushGate = async () => {
  let tm;
  try {
    let d = {}; try { const r = await (await caches.open('wt-pend')).match('dev'); if (r) d = await r.json() } catch (err) {}
    if (!d.t) return 'unknown';
    const ctl = new AbortController(); tm = setTimeout(() => ctl.abort(), 4000);
    const r = await fetch((d.srv || 'https://vps-ac631ce1.vps.ovh.net') + '/gate/me', { headers: { Authorization: 'Bearer ' + d.t }, cache: 'no-store', signal: ctl.signal });
    if (r.status === 401) return 'revoked';
    if (r.status === 200) { const j = await r.json(); if (j && j.ok && j.id) return 'allowed' }
    return 'unknown';
  } catch (err) { return 'unknown' } finally { if (tm) clearTimeout(tm) }
};
// one short line for the lock screen: BUY = what, price, stop, sell-by; SELL = what + result; anything else = its first sentence.
// Under it always the same short second line (owner, 29 Dec 2026: on every notification). The first line is kept to 90 characters, so that
// both fit in the about four lines a locked iPhone shows and the second one is never what gets cut off.
const NFA = 'Not financial advice';
function oneLine(b, kind) {
  const L = String(b || '').split('\n').map(x => x.trim()).filter(x => x && !/^(Not financial advice|X1, not advice|Not advice)/i.test(x));
  if (!L.length) return '';
  // only the number right after the word stop, and only when the line does not name it already (29 Dec 2026: a Hermes line named its buy price as a second stop)
  const STOP = /stop(?:-loss)?:?\s+[~$]*(\d[\d,]*\.?\d*)/i, sl = STOP.test(L[0]) ? null : L.slice(1).map(x => x.match(STOP)).find(Boolean);
  let o;
  if (kind === 'buy') { const st = sl && sl[1], by = (L.find(x => /sells? by/i.test(x)) || '').match(/sells? by ([^,.(]+)/i);
    o = L[0].replace(/\s+now\s+/i, ' ').replace(/\.? A look, not a buy call\.?( You decide\.?)?/i, '') + (st ? ' · stop ' + st : '') + (by ? ' · sell by ' + by[1].replace(/\s+at the latest/i, '').trim() : '') }
  // a stock's sale by a daily rule waits for the next open; the phone said "Sell now" under it (29 Dec 2026)
  else if (kind === 'sell') { const r = (L.join(' ').match(/Result about ([+\-−]?\d[\d.]*%)/) || [])[1]; o = (/when (the US market|New York) opens|next (US |New York )?open/i.test(L.slice(0, 2).join(' ')) ? 'Sell when New York opens' : 'Sell now') + (r ? ' · result ' + r : '') }
  else o = (L[0].match(/^.{12,}?[.!?](?=\s|$)/) || [L[0]])[0];
  o = o.replace(/\s+/g, ' ').trim();
  return o.length > 90 ? o.slice(0, 88).replace(/\s+\S*$/, '').replace(/[\s·,;:.]+$/, '') + '…' : o;
}
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json() } catch (err) { d = { body: e.data && e.data.text() } }
  e.waitUntil((async () => {
    // owner, 17 Dec 2026: a phone whose WOLF access was taken back (or never given) gets no more alerts
    const access = await pushGate();
    if (access === 'revoked') {
      try { const s = await self.registration.pushManager.getSubscription(); if (s) { fetch('https://wolf-push.wolf5b66b5.workers.dev/unsub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: s.endpoint }) }).catch(() => 0); await s.unsubscribe() } } catch (err) {}
      return self.registration.showNotification('WOLF', { body: 'WOLF is not active on this phone. Ask the owner for an access code.\n' + NFA, icon: 'icon.png', tag: 'wgoff' });
    }
    if (access !== 'allowed') return self.registration.showNotification('WOLF', { body: 'New WOLF alert. This phone could not be checked just now, so open WOLF to read it.\n' + NFA, icon: 'icon.png', tag: 'wgoffline', silent: d.kind !== 'sell' });
    const cfg = await cfgGet();
    let silent = !!d.silent;
    try { if (Array.isArray(cfg.qh)) { const h = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', hour: '2-digit', hour12: false }).format(new Date()) % 24, [a, b] = cfg.qh; if (a > b ? (h >= a || h < b) : (h >= a && h < b)) silent = true } } catch (err) {}
    let bd = d.body || '';
    // BUY alerts carry a size share (sz: 1 = one trade, 0.5 = half money, 0.1-0.4 = a WOLF 90 step); with the budget saved in the app the line shows her own amount
    try { if (d.kind === 'buy' && cfg.per > 0 && d.sz > 0) { let a = cfg.per * d.sz; const st = a >= 5000 ? 500 : a >= 1000 ? 100 : a >= 200 ? 50 : a >= 50 ? 10 : a >= 10 ? 5 : 1; a = Math.max(st, Math.floor(a / st) * st); const n = a.toLocaleString('en-US'); bd = bd.replace(/💰 Amount:[^\n]*/, '💰 Amount: ' + (cfg.cur === 'kr' ? n.replace(/,/g, ' ') + ' kr' : (cfg.cur || '$') + n) + (d.sz === 0.5 ? ' (half money: weak market)' : '')) } } catch (err) {}
    // owner 18 Dec 2026: a phone notification is ONE short line (the full text, with the disclaimer, stays in the app's alert inbox)
    bd = oneLine(bd, d.kind);
    const title = cfg.priv ? '🐺 WOLF Trade' : String(d.title || 'WOLF Trade').replace(/^[^·]*\b(ADVANCED|SIMPLE|PRO|BEGINNER)\b[^·]*·\s*/i, ''), body = (cfg.priv ? 'New alert. Open WOLF to see it.' : bd) + (cfg.priv || bd ? '\n' : '') + NFA;
    const tag = 'w' + String((d.title || '') + '|' + (d.body || '')).split('').reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7);
    await note('last', { at: Date.now(), title: cfg.priv ? '' : (d.title || '') });
    await self.registration.showNotification(title, { body, icon: 'icon.png', badge: 'badge96.png', data: d.url || './', silent, tag });
  })());
});
// Tap on an alert: remember the link, hand it to an open app window (iOS often only brings the app forward), otherwise open the app on it.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = e.notification.data || './', ts = Date.now();
  e.waitUntil((async () => {
    await note('opened', { at: ts });
    try { const c = await caches.open('wt-pend'); await c.put('pend', new Response(JSON.stringify({ u: url, ts }), { headers: { 'Content-Type': 'application/json' } })) } catch (err) {}
    const ws = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = ws.find(c => new URL(c.url).pathname.indexOf('/wolf/trade') === 0) || null;
    if (w) { try { w.postMessage({ wolfOpen: url, ts }) } catch (err) {} try { await w.focus(); return } catch (err) {} }
    await clients.openWindow(url);
  })());
});
