// WOLF Trade service worker: makes the app installable and lets it open offline with the last data.
// Network first for everything (so updates and live data always win); the cache is only the fallback.
const C = 'wt-v13';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'index.html', 'manifest.json', 'icon.png', 'icon180.png']).catch(() => 0))) });
self.addEventListener('activate', e => { e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== C) await caches.delete(k); await self.clients.claim() })()) });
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
  e.waitUntil(self.registration.showNotification(d.title || 'WOLF Trade', { body: d.body || '', icon: 'icon.png', badge: 'icon180.png', data: d.url || './' }));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.openWindow(e.notification.data || './')) });
