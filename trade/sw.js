// WOLF Trade service worker: makes the app installable and lets it open offline with the last data.
// Network first for everything (so updates and live data always win); the cache is only the fallback.
const C = 'wt-v210';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'index.html', 'manifest.json', 'icon.png', 'icon180.png', 'icon32.png', 'favicon.svg', 'gate.js', 'tvlink.js', 'account.js', 'rooms.js', 'lens.js', 'wolf.js', 'fonts/inter-latin.woff2', 'fonts/space-grotesk-latin.woff2']).catch(() => 0))) });
self.addEventListener('activate', e => { e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== C && k !== 'wt-pend') await caches.delete(k); await self.clients.claim() })()) });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // the WOLF server's closed data (approved phones only) is kept too, so the app still opens offline with the last data
  const vault = u.origin === 'https://vps-ac631ce1.vps.ovh.net' && u.pathname.startsWith('/data/');
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !vault)) return;
  if (!vault && e.request.headers.has('Authorization')) return;   // per-user answers (account, rooms, gate) are never kept on the device
  e.respondWith((async () => {
    try {
      const r = await fetch(e.request);
      if (r && r.ok) { const c = await caches.open(C); c.put(e.request, r.clone()) }
      if (vault && r && r.status === 401) { const c = await caches.open(C); for (const k of await c.keys()) if (k.url.startsWith(u.origin + '/data/')) await c.delete(k) }   // access taken back: forget the data
      return r;
    } catch (err) {
      const m = await caches.match(e.request, { ignoreSearch: u.pathname.endsWith('.json') });
      if (m) return m;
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
// one short line for the lock screen: BUY = what, price, stop, sell-by; SELL = what + result; anything else = its first sentence
function oneLine(b, kind) {
  const L = String(b || '').split('\n').map(x => x.trim()).filter(x => x && !/^(Not financial advice|X1, not advice|Not advice)/i.test(x));
  if (!L.length) return '';
  const num = re => { const l = L.find(x => re.test(x)); const m = l && l.match(/(-?\d[\d,]*\.?\d*)/); return m ? m[1] : null };
  let o;
  if (kind === 'buy') { const st = num(/stop/i), by = (L.find(x => /sells? by/i.test(x)) || '').match(/sells? by ([^,.(]+)/i);
    o = L[0].replace(/\s+now\s+/i, ' ') + (st ? ' · stop ' + st : '') + (by ? ' · sell by ' + by[1].replace(/\s+at the latest/i, '').trim() : '') }
  else if (kind === 'sell') { const r = (L.join(' ').match(/Result about ([+\-−]?\d[\d.]*%)/) || [])[1]; o = 'Sell now' + (r ? ' · result ' + r : '') }
  else o = (L[0].match(/^.{12,}?[.!?](?=\s|$)/) || [L[0]])[0];
  o = o.replace(/\s+/g, ' ').trim();
  return o.length > 120 ? o.slice(0, 117).replace(/\s+\S*$/, '') + '…' : o;
}
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json() } catch (err) { d = { body: e.data && e.data.text() } }
  e.waitUntil((async () => {
    // owner, 17 Dec 2026: a phone whose WOLF access was taken back (or never given) gets no more alerts
    const access = await pushGate();
    if (access === 'revoked') {
      try { const s = await self.registration.pushManager.getSubscription(); if (s) { fetch('https://wolf-push.wolf5b66b5.workers.dev/unsub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: s.endpoint }) }).catch(() => 0); await s.unsubscribe() } } catch (err) {}
      return self.registration.showNotification('WOLF', { body: 'WOLF is not active on this phone. Ask the owner for an access code.', icon: 'icon.png', tag: 'wgoff' });
    }
    // Quiet, 23 Dec 2026: a test call the owner asked for. Its arrival time is noted for the Quiet page, which shows how long it took.
    if (d.kind === 'ring') { await note('ring', { id: String(d.rid || ''), sent: +d.sent || 0, got: Date.now() }); return self.registration.showNotification('WOLF test call', { body: 'WOLF can reach this phone.', icon: 'icon.png', badge: 'badge96.png', data: 'companion.html', tag: 'wring' }) }
    if (access !== 'allowed') return self.registration.showNotification('WOLF', { body: 'New WOLF alert. This phone could not be checked just now, so open WOLF to read it.', icon: 'icon.png', tag: 'wgoffline', silent: d.kind !== 'sell' });
    const cfg = await cfgGet();
    // Quiet: a call for one of the owner's two prices shows their own words. The words are in the 'quiet' note written by the Quiet page and never leave this phone.
    let q = null; if (d.kind === 'line' && d.lid) { try { const r = await (await caches.open('wt-pend')).match('quiet'); q = r ? (await r.json())[d.lid] || null : null } catch (err) {} }
    if (q) {
      const qt = String(d.sym || 'It').slice(0, 12) + (d.up ? ' rose to ' : ' fell to ') + String(d.p || 'your price').slice(0, 16), qb = d.up ? 'It passed your upper price.' : 'You said: “' + String(q.w || '').slice(0, 140) + '”';
      await note('last', { at: Date.now(), title: cfg.priv ? '' : qt });
      return self.registration.showNotification(cfg.priv ? '🐺 WOLF Trade' : qt, { body: cfg.priv ? 'New alert. Open WOLF to see it.' : qb, icon: 'icon.png', badge: 'badge96.png', data: 'companion.html#call=' + encodeURIComponent(q.id), tag: 'wq' + q.id + (d.up ? 'u' : 'd') });
    }
    let silent = !!d.silent;
    try { if (Array.isArray(cfg.qh)) { const h = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', hour: '2-digit', hour12: false }).format(new Date()) % 24, [a, b] = cfg.qh; if (a > b ? (h >= a || h < b) : (h >= a && h < b)) silent = true } } catch (err) {}
    let bd = d.body || '';
    // BUY alerts carry a size share (sz: 1 = one trade, 0.5 = half money, 0.1-0.4 = a WOLF 90 step); with the budget saved in the app the line shows her own amount
    try { if (d.kind === 'buy' && cfg.per > 0 && d.sz > 0) { let a = cfg.per * d.sz; const st = a >= 5000 ? 500 : a >= 1000 ? 100 : a >= 200 ? 50 : a >= 50 ? 10 : a >= 10 ? 5 : 1; a = Math.max(st, Math.floor(a / st) * st); const n = a.toLocaleString('en-US'); bd = bd.replace(/💰 Amount:[^\n]*/, '💰 Amount: ' + (cfg.cur === 'kr' ? n.replace(/,/g, ' ') + ' kr' : (cfg.cur || '$') + n) + (d.sz === 0.5 ? ' (half money: weak market)' : '')) } } catch (err) {}
    // owner 18 Dec 2026: a phone notification is ONE short line (the full text, with the disclaimer, stays in the app's alert inbox)
    bd = oneLine(bd, d.kind);
    const title = cfg.priv ? '🐺 WOLF Trade' : String(d.title || 'WOLF Trade').replace(/^[^·]*\b(ADVANCED|SIMPLE|PRO|BEGINNER)\b[^·]*·\s*/i, ''), body = cfg.priv ? 'New alert. Open WOLF to see it.' : bd;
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
    // a Quiet call belongs to the Quiet page: only that page is handed the link, otherwise it is opened
    const quiet = String(url).indexOf('companion.html') === 0;
    const w = ws.find(c => { const p = new URL(c.url).pathname; return p.indexOf('/wolf/trade') === 0 && (!quiet || /companion\.html$/.test(p)) }) || null;
    if (w) { try { w.postMessage({ wolfOpen: url, ts }) } catch (err) {} try { await w.focus(); return } catch (err) {} }
    await clients.openWindow(url);
  })());
});
