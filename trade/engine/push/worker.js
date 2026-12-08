// WOLF Trade push server (Cloudflare Worker, free plan).
// The app sends its Web-Push subscription here; the engine (GitHub Actions) reads the list with a secret key and sends the alerts itself.
// KV binding: SUBS. Secret: READ_KEY.
const ORIGIN = 'https://mandanamkl-eng.github.io';
const cors = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', ...cors } });
async function hash(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 32) }
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (u.pathname === '/sub' && req.method === 'POST') {
      let b; try { b = await req.json() } catch (e) { return J({ ok: false }, 400) }
      const s = b && b.sub;
      if (!s || typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || !s.keys || !s.keys.p256dh || !s.keys.auth || JSON.stringify(b).length > 16000) return J({ ok: false }, 400);
      const k = 's:' + await hash(s.endpoint);
      let old = {}; try { old = JSON.parse(await env.SUBS.get(k) || '{}') } catch (e) {}
      const own = Array.isArray(b.own) ? b.own.slice(0, 50).filter(o => o && typeof o.t === 'string' && /^[A-Z0-9.\-]{1,12}$/.test(o.t) && +o.px > 0).map(o => ({ id: String(o.id || '').slice(0, 40), t: o.t, px: +o.px, tp: +o.tp > 0 ? +o.tp : null, sl: +o.sl > 0 ? +o.sl : null, wx: !!o.wx })) : [];
      const ids = new Set(own.map(o => o.id));
      await env.SUBS.put(k, JSON.stringify({ own, fired: (old.fired || []).filter(f => ids.has(f.split('|')[0] + '|' + f.split('|')[1] + '|' + f.split('|')[2])).slice(-300), sub: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } }, lang: b.lang === 'fa' ? 'fa' : 'en', fav: Array.isArray(b.fav) ? b.fav.slice(0, 200).map(String) : [], pos: Array.isArray(b.pos) ? b.pos.slice(0, 100).map(x => String(x).slice(0, 80)) : null, at: Date.now() }));
      return J({ ok: true });
    }
    if (u.pathname === '/unsub' && req.method === 'POST') {
      let b; try { b = await req.json() } catch (e) { return J({ ok: false }, 400) }
      if (b && typeof b.endpoint === 'string') await env.SUBS.delete('s:' + await hash(b.endpoint));
      return J({ ok: true });
    }
    if (u.pathname === '/subs' && req.method === 'GET') {
      if (!env.READ_KEY || req.headers.get('X-Key') !== env.READ_KEY) return J({ ok: false }, 403);
      const out = []; let cur;
      do { const l = await env.SUBS.list({ prefix: 's:', cursor: cur }); for (const k of l.keys) { const v = await env.SUBS.get(k.name); if (v) out.push({ id: k.name, ...JSON.parse(v) }) } cur = l.list_complete ? null : l.cursor } while (cur);
      return J({ ok: true, subs: out });
    }
    if (u.pathname === '/fired' && req.method === 'POST') {   // the engine marks personal alerts as sent (each one only once)
      if (!env.READ_KEY || req.headers.get('X-Key') !== env.READ_KEY) return J({ ok: false }, 403);
      const b = await req.json(); const v = await env.SUBS.get(b.id); if (!v) return J({ ok: false }, 404);
      const o = JSON.parse(v); o.fired = (o.fired || []).concat((b.keys || []).map(String)).slice(-300); await env.SUBS.put(b.id, JSON.stringify(o));
      return J({ ok: true });
    }
    if (u.pathname === '/gone' && req.method === 'POST') {   // the engine removes dead subscriptions (410 from the push service)
      if (!env.READ_KEY || req.headers.get('X-Key') !== env.READ_KEY) return J({ ok: false }, 403);
      const b = await req.json(); for (const id of (b.ids || [])) await env.SUBS.delete(id);
      return J({ ok: true });
    }
    return J({ ok: true, name: 'WOLF Trade push' });
  }
};
