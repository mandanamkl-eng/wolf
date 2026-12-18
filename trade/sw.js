// WOLF Trade service worker: makes the app installable and lets it open offline with the last data.
// Network first for everything (so updates and live data always win); the cache is only the fallback.
const C = 'wt-v129';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'index.html', 'manifest.json', 'icon.png', 'icon180.png', 'gate.js', 'tvlink.js']).catch(() => 0))) });
self.addEventListener('activate', e => { e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== C && k !== 'wt-pend') await caches.delete(k); await self.clients.claim() })()) });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // the WOLF server's closed data (approved phones only) is kept too, so the app still opens offline with the last data
  const vault = u.origin === 'https://vps-ac631ce1.vps.ovh.net' && u.pathname.startsWith('/data/');
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !vault)) return;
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
// true only when the WOLF server clearly says "no access" (401). Offline, slow or an old server = alerts as before.
const gateOff = async () => { try {
  let d = {}; try { const r = await (await caches.open('wt-pend')).match('dev'); if (r) d = await r.json() } catch (err) {}
  const ctl = new AbortController(); setTimeout(() => ctl.abort(), 4000);
  const r = await fetch((d.srv || 'https://vps-ac631ce1.vps.ovh.net') + '/gate/me', { headers: d.t ? { Authorization: 'Bearer ' + d.t } : {}, cache: 'no-store', signal: ctl.signal });
  return !!d.t && r.status === 401 } catch (err) { return false } };   // 18 Dec 2026: only a phone that HAD an access code and lost it is switched off (a missing local code never kills alerts)
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json() } catch (err) { d = { body: e.data && e.data.text() } }
  e.waitUntil((async () => {
    // owner, 17 Dec 2026: a phone whose WOLF access was taken back (or never given) gets no more alerts
    if (await gateOff()) {
      try { const s = await self.registration.pushManager.getSubscription(); if (s) { fetch('https://wolf-push.wolf5b66b5.workers.dev/unsub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: s.endpoint }) }).catch(() => 0); await s.unsubscribe() } } catch (err) {}
      return self.registration.showNotification('WOLF', { body: 'WOLF is not active on this phone. Ask the owner for an access code.', icon: 'icon.png', tag: 'wgoff' });
    }
    const cfg = await cfgGet();
    let silent = !!d.silent;
    try { if (Array.isArray(cfg.qh)) { const h = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', hour: '2-digit', hour12: false }).format(new Date()) % 24, [a, b] = cfg.qh; if (a > b ? (h >= a || h < b) : (h >= a && h < b)) silent = true } } catch (err) {}
    let bd = d.body || '';
    // BUY alerts carry a size share (sz: 1 = one trade, 0.5 = half money, 0.1-0.4 = a WOLF 90 step); with the budget saved in the app the line shows her own amount
    try { if (d.kind === 'buy' && cfg.per > 0 && d.sz > 0) { let a = cfg.per * d.sz; const st = a >= 5000 ? 500 : a >= 1000 ? 100 : a >= 200 ? 50 : a >= 50 ? 10 : a >= 10 ? 5 : 1; a = Math.max(st, Math.floor(a / st) * st); const n = a.toLocaleString('en-US'); bd = bd.replace(/💰 Amount:[^\n]*/, '💰 Amount: ' + (cfg.cur === 'kr' ? n.replace(/,/g, ' ') + ' kr' : (cfg.cur || '$') + n) + (d.sz === 0.5 ? ' (half money: weak market)' : '')) } } catch (err) {}
    // owner policy (15 Dec 2026): every alert ends with the short disclaimer
    if (bd && !/Not financial advice\. Every trade has risk/.test(bd)) bd = bd.replace(/\s*(Not financial advice|Not advice)\.?\s*$/, '') + '\nNot financial advice. Every trade has risk; figures are estimates.';
    const title = cfg.priv ? '🐺 WOLF Trade' : (d.title || 'WOLF Trade'), body = cfg.priv ? 'New alert. Open WOLF to see it.' : bd;
    const tag = 'w' + String((d.title || '') + '|' + (d.body || '')).split('').reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7);
    await note('last', { at: Date.now(), title: cfg.priv ? '' : (d.title || '') });
    await self.registration.showNotification(title, { body, icon: 'icon.png', badge: 'icon180.png', data: d.url || './', silent, tag });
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
