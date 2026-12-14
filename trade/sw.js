// WOLF Trade service worker: makes the app installable and lets it open offline with the last data.
// Network first for everything (so updates and live data always win); the cache is only the fallback.
const C = 'wt-v43';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'index.html', 'trust.js', 'strategies.json', 'manifest.json', 'icon.png', 'icon180.png']).catch(() => 0))) });
self.addEventListener('activate', e => { e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== C && k !== 'wt-pend') await caches.delete(k); await self.clients.claim() })()) });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      const r = await fetch(e.request);
      if (r && r.ok) { const c = await caches.open(C); c.put(e.request, r.clone()) }
      return r;
    } catch (err) {
      const m = await caches.match(e.request, { ignoreSearch: u.pathname.endsWith('.json') });
      if (m) return m;
      throw err;
    }
  })());
});
// Web-push handler (ready for when a push server is added; ntfy does the alerts today)
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json() } catch (err) { d = { body: e.data && e.data.text() } }
  e.waitUntil(self.registration.showNotification(d.title || 'WOLF Trade', { body: d.body || '', icon: 'icon.png', badge: 'icon180.png', data: d.url || './', silent: !!d.silent }));
});
// Tap on an alert: remember the link, hand it to an open app window (iOS often only brings the app forward), otherwise open the app on it.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = e.notification.data || './', ts = Date.now();
  e.waitUntil((async () => {
    try { const c = await caches.open('wt-pend'); await c.put('pend', new Response(JSON.stringify({ u: url, ts }), { headers: { 'Content-Type': 'application/json' } })) } catch (err) {}
    const ws = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = ws.find(c => new URL(c.url).pathname.indexOf('/wolf/trade') === 0) || null;
    if (w) { try { w.postMessage({ wolfOpen: url, ts }) } catch (err) {} try { await w.focus(); return } catch (err) {} }
    await clients.openWindow(url);
  })());
});
