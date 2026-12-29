// WOLF Trade push server (Cloudflare Worker, free plan).
// The app sends its Web-Push subscription here; the engine (GitHub Actions) reads the list with a secret key and sends the alerts itself.
// KV binding: SUBS. Secret: READ_KEY.
// Optional plain variables (Cloudflare dashboard > the worker > Settings > Variables):
//   ETORO_MAX_ORDER_USD  largest single REAL-money buy this worker passes on (default 2000)
//   ETORO_MAX_DAY_USD    largest REAL-money total one phone may buy in a day (default 5000)
//   ETORO_MAX_BUYS_DAY   most REAL-money buys one phone may send in a day (default 6)
//   GATE_URL             the WOLF server that knows which phones have access (default: the WOLF server)
//   GATE_ENFORCE         "0" = do not ask for the phone's access key (only while old app versions are still in use)
const ORIGIN = 'https://mandanamkl-eng.github.io';
const GATE = 'https://vps-ac631ce1.vps.ovh.net';

// ---- phone lock (security review 3 and 9, 19 Dec 2026). The worker used to serve anybody: alerts could be registered and the
// eToro bridge used without a WOLF access key. Now the app sends its device key with every call and the worker asks the WOLF
// server "does this phone have access?". The key is never stored: only the phone's short id from the server's answer is kept.
// Answers: {s:'ok',id} access · {s:'no'} no access or access taken back · {s:'down'} the WOLF server did not answer.
const seen = new Map();   // hash of the key -> { s, id, at }   (memory of this worker instance only; 5 minutes for ok, 30 s for no)
async function gateCheck(key, env) {
  if (typeof key !== 'string' || key.length < 20 || key.length > 200) return { s: 'no' };
  const h = await hash('gate|' + key), c = seen.get(h), t = Date.now();
  if (c && t - c.at < (c.s === 'ok' ? 300000 : 30000)) return c;
  let out;
  try {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 6000);
    const r = await (globalThis.__gateFetch || fetch)((env.GATE_URL || GATE).replace(/\/+$/, '') + '/gate/me', { headers: { Authorization: 'Bearer ' + key }, signal: ctl.signal });
    clearTimeout(tm);
    if (r.status === 200) { const j = await r.json(); out = j && j.ok && j.id ? { s: 'ok', id: String(j.id).slice(0, 40) } : { s: 'down' } }
    else out = r.status === 401 ? { s: 'no' } : { s: 'down' };
  } catch (e) { out = { s: 'down' } }
  if (out.s !== 'down') { if (seen.size > 5000) seen.clear(); seen.set(h, { ...out, at: t }) }
  return out;
}
const enforce = env => env.GATE_ENFORCE !== '0';
// the engine's key is compared through a hash, so the time the comparison takes says nothing about the key
const keyOk = async (req, env) => !!env.READ_KEY && (await hash('rk|' + (req.headers.get('X-Key') || ''))) === (await hash('rk|' + env.READ_KEY));
// a simple brake per phone (memory of this worker instance): at most n calls a minute
const hits = new Map();
function limited(who, n, t = Date.now()) { if (hits.size > 5000) hits.clear(); const r = hits.get(who); if (!r || t - r[0] >= 60000) { hits.set(who, [t, 1]); return false } return ++r[1] > n }
const envNum = (env, k, d) => { const v = +env[k]; return Number.isFinite(v) && v > 0 ? v : d };
const dayKey = (id, t = Date.now()) => 'cap:' + id + ':' + new Date(t).toISOString().slice(0, 10);
const cors = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,X-Etoro-Api,X-Etoro-User' };
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', ...cors } });
async function hash(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 32) }

// ---- eToro bridge. eToro's API cannot be called from a web page (no CORS), so the app sends each request here and this
// worker passes it on unchanged. The user's two eToro keys come in the request headers, are used for that one call and are
// never stored or logged. Only a fixed list of operations is allowed: find a symbol, BUY (no leverage, never short),
// check an order, CLOSE a position, read the portfolio. No withdrawals exist in eToro's API.
const ET = 'https://public-api.etoro.com';
const uuid = () => crypto.randomUUID();
const num = (x, lo, hi) => { const v = +x; return Number.isFinite(v) && v >= lo && v <= hi ? v : null };
function etoroReq(b) {
  const demo = b.env !== 'real', E = demo ? 'demo' : 'real';
  const a = b.args || {};
  switch (b.op) {
    case 'find': { const s = String(a.symbol || '').toUpperCase(); if (!/^[A-Z0-9.\-]{1,15}$/.test(s)) return null;
      return { m: 'GET', u: '/api/v2/market-data/instruments?symbols=' + encodeURIComponent(s) } }
    case 'search': { const q = String(a.query || '').slice(0, 40); if (!q) return null;
      return { m: 'GET', u: '/api/v2/market-data/instruments/search?limit=10&query=' + encodeURIComponent(q) } }
    case 'buy': { const id = num(a.instrumentId, 1, 1e9), amt = num(a.amount, 1, demo ? 1e5 : 1e6); if (!id || !amt) return null;
      const body = { action: 'open', transaction: 'buy', instrumentId: Math.round(id), orderType: 'mkt', leverage: 1, amount: Math.round(amt * 100) / 100, orderCurrency: 'usd' };
      const sl = num(a.stopLossRate, 0.0000001, 1e9); if (sl) { body.stopLossRate = sl; body.stopLossType = 'fixed' }
      const tp = num(a.takeProfitRate, 0.0000001, 1e9); if (tp) body.takeProfitRate = tp;
      const rid = /^[0-9a-f-]{36}$/i.test(a.rid || '') ? a.rid : uuid();
      return { m: 'POST', u: demo ? '/api/v2/trading/execution/demo/orders' : '/api/v2/trading/execution/orders', body, rid, buy: true, real: !demo, amt: body.amount, stop: !!sl } }
    case 'order': { const o = num(a.orderId, 1, 9e18); if (!o) return null;
      return { m: 'GET', u: (demo ? '/api/v2/trading/info/demo/orders:lookup' : '/api/v2/trading/info/orders:lookup') + '?orderId=' + Math.round(o) } }
    case 'close': { const p = num(a.positionId, 1, 9e18), id = num(a.instrumentId, 1, 1e9); if (!p || !id) return null;
      const body = demo ? { InstrumentID: Math.round(id), UnitsToDeduct: null } : { InstrumentId: Math.round(id), UnitsToDeduct: null };
      return { m: 'POST', u: '/api/v1/trading/execution/' + (demo ? 'demo/' : '') + 'market-close-orders/positions/' + Math.round(p), body } }
    case 'closeinfo': { const o = num(a.orderId, 1, 9e18); if (!o) return null;
      return { m: 'GET', u: '/api/v1/trading/info/' + E + '/close-orders/' + Math.round(o) } }
    case 'portfolio': return { m: 'GET', u: '/api/v1/trading/info/' + E + '/portfolio' };
  }
  return null;
}
// A refusal by the worker itself. It carries a 4xx "status" and a plain sentence, so the app shows it as a clear "not sent"
// (never as "unknown": nothing went to eToro).
const no = (status, error, msg, http = 400) => J({ ok: false, status, error, wolf: true, data: { errorMessage: msg } }, http);
async function etoro(req, env, fetchFn) {
  const api = req.headers.get('X-Etoro-Api') || '', usr = req.headers.get('X-Etoro-User') || '';
  if (!api || !usr || api.length > 4000 || usr.length > 4000) return J({ ok: false, status: 401, error: 'keys' }, 400);
  let b; try { b = await req.json() } catch (e) { return J({ ok: false, error: 'json' }, 400) }
  const r = etoroReq(b || {}); if (!r) return J({ ok: false, error: 'op' }, 400);
  // 1) only phones with WOLF access. BUY needs a clear yes. Selling, checking an order and reading the portfolio also work while the
  //    WOLF server cannot be reached: a server problem must never stand between a person and their exit.
  let who = 'ip:' + (req.headers.get('CF-Connecting-IP') || '?');
  if (enforce(env)) {
    const g = await gateCheck(b.dk, env);
    if (g.s === 'no') return no(403, 'access', 'This phone has no WOLF access. Nothing was sent to eToro.', 401);
    if (g.s === 'down' && r.buy) return no(403, 'gate', 'The WOLF server could not confirm this phone right now. Nothing was sent to eToro. Try again in a minute.', 503);
    if (g.s === 'ok') who = 'dev:' + g.id;
  }
  // 2) brake: 60 calls a minute per phone, 6 buys a minute
  if (limited(who, 60) || (r.buy && limited(who + '|buy', 6))) return J({ ok: false, status: 429, error: 'rate', wolf: true, retry: '60' }, 429);
  // 3) REAL money: hard limits per order and per day, and a buy without a stop-loss only when the person confirmed exactly that
  let cap = null;
  if (r.buy && r.real) {
    const a = (b.args || {}), maxO = envNum(env, 'ETORO_MAX_ORDER_USD', 2000), maxD = envNum(env, 'ETORO_MAX_DAY_USD', 5000), maxN = envNum(env, 'ETORO_MAX_BUYS_DAY', 6);
    if (r.amt > maxO) return no(422, 'cap', 'WOLF safety limit: one real-money order can be at most $' + maxO + '. Nothing was sent to eToro.');
    if (!r.stop && a.noStopOk !== true) return no(422, 'stop', 'This real-money order has no stop-loss and that was not confirmed. Nothing was sent to eToro.');
    if (Math.round(+a.confirmAmount * 100) / 100 !== r.amt) return no(422, 'confirm', 'The amount was not confirmed on the phone. Update WOLF and try again. Nothing was sent to eToro.');
    const k = dayKey(who); let d = { usd: 0, n: 0, rids: [] }; try { d = { ...d, ...JSON.parse(await env.SUBS.get(k) || '{}') } } catch (e) { }
    const again = d.rids.includes(r.rid);   // the same request sent again (after an unclear answer) is not counted twice
    if (!again) {
      if (d.n + 1 > maxN) return no(422, 'cap', 'WOLF safety limit: at most ' + maxN + ' real-money buys a day from one phone. Nothing was sent to eToro.');
      if (d.usd + r.amt > maxD) return no(422, 'cap', 'WOLF safety limit: at most $' + maxD + ' of real-money buys a day from one phone ($' + Math.round(d.usd) + ' used today). Nothing was sent to eToro.');
      d.usd += r.amt; d.n += 1; d.rids = d.rids.concat(r.rid).slice(-20);
      try { await env.SUBS.put(k, JSON.stringify(d), { expirationTtl: 3 * 86400 }) } catch (e) { return no(503, 'cap', 'The daily limit could not be checked. Nothing was sent to eToro. Try again in a minute.', 503) }
    }
    cap = { k, d, again };
  }
  const h = { 'x-api-key': api, 'x-user-key': usr, 'x-request-id': r.rid || uuid(), 'Accept': 'application/json' };
  if (r.body) h['Content-Type'] = 'application/json';
  let res; try { res = await fetchFn(ET + r.u, { method: r.m, headers: h, body: r.body ? JSON.stringify(r.body) : undefined }) } catch (e) { return J({ ok: false, status: 0, error: 'network' }, 502) }
  let data = null; const txt = await res.text(); try { data = JSON.parse(txt) } catch (e) { data = { text: txt.slice(0, 500) } }
  // a clear "no" from eToro (4xx) gives the day allowance back; anything unclear stays counted
  if (cap && !cap.again && res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 425 && res.status !== 429) {
    try { const d = cap.d; d.usd = Math.max(0, d.usd - r.amt); d.n = Math.max(0, d.n - 1); d.rids = d.rids.filter(x => x !== r.rid); await env.SUBS.put(cap.k, JSON.stringify(d), { expirationTtl: 3 * 86400 }) } catch (e) { }
  }
  return J({ ok: res.ok, status: res.status, data, retry: res.headers.get('Retry-After') || null });
}
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (u.pathname === '/etoro' && req.method === 'POST') return etoro(req, env, (globalThis.__etoroFetch || fetch));
    if (u.pathname === '/sub' && req.method === 'POST') {
      let b; try { b = await req.json() } catch (e) { return J({ ok: false }, 400) }
      const s = b && b.sub;
      if (!s || typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || !s.keys || !s.keys.p256dh || !s.keys.auth || JSON.stringify(b).length > 16000) return J({ ok: false }, 400);
      // only phones with WOLF access may register for alerts; the phone's id is kept with the registration so the sender can
      // skip a phone whose access was taken back later. WOLF server not reachable = keep what was known before.
      const g = enforce(env) ? await gateCheck(b.dk, env) : { s: 'off' };
      if (g.s === 'no') return J({ ok: false, why: 'no access' }, 401);
      if (limited('sub:' + (g.id || req.headers.get('CF-Connecting-IP') || '?'), 30)) return J({ ok: false, why: 'too many requests' }, 429);
      const k = 's:' + await hash(s.endpoint);
      let old = {}; try { old = JSON.parse(await env.SUBS.get(k) || '{}') } catch (e) {}
      const devId = g.s === 'ok' ? g.id : (old.dev || null);
      const own = Array.isArray(b.own) ? b.own.slice(0, 50).filter(o => o && typeof o.t === 'string' && /^[A-Z0-9.\-]{1,12}$/.test(o.t) && +o.px > 0).map(o => ({ id: String(o.id || '').slice(0, 40), t: o.t, px: +o.px, tp: +o.tp > 0 ? +o.tp : null, sl: +o.sl > 0 ? +o.sl : null, wx: !!o.wx })) : [];
      const ids = new Set(own.map(o => o.id));
      await env.SUBS.put(k, JSON.stringify({ own, fired: (old.fired || []).filter(f => ids.has(f.split('|')[0] + '|' + f.split('|')[1] + '|' + f.split('|')[2])).slice(-300), sub: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } }, lang: b.lang === 'fa' ? 'fa' : 'en', fav: Array.isArray(b.fav) ? b.fav.slice(0, 200).map(String) : [], pos: Array.isArray(b.pos) ? b.pos.slice(0, 100).map(x => String(x).slice(0, 80)) : null,
        np: b.np && typeof b.np === 'object' ? { lv: Array.isArray(b.np.lv) ? ['S', 'A', 'P'].filter(x => b.np.lv.includes(x)) : null, allsell: !!b.np.allsell, quiet: !!b.np.quiet, turn: !!b.np.turn } : null,   // this phone's alert settings
        dev: devId, at: Date.now() }));
      return J({ ok: true });
    }
    if (u.pathname === '/unsub' && req.method === 'POST') {
      let b; try { b = await req.json() } catch (e) { return J({ ok: false }, 400) }
      if (b && typeof b.endpoint === 'string') await env.SUBS.delete('s:' + await hash(b.endpoint));
      return J({ ok: true });
    }
    if (u.pathname === '/subs' && req.method === 'GET') {
      if (!(await keyOk(req, env))) return J({ ok: false }, 403);
      const out = []; let cur;
      do { const l = await env.SUBS.list({ prefix: 's:', cursor: cur }); for (const k of l.keys) { const v = await env.SUBS.get(k.name); if (v) out.push({ id: k.name, ...JSON.parse(v) }) } cur = l.list_complete ? null : l.cursor } while (cur);
      return J({ ok: true, subs: out });
    }
    if (u.pathname === '/fired' && req.method === 'POST') {   // the engine marks personal alerts as sent (each one only once)
      if (!(await keyOk(req, env))) return J({ ok: false }, 403);
      const b = await req.json(); if (!b || typeof b.id !== 'string' || !b.id.startsWith('s:')) return J({ ok: false }, 400); const v = await env.SUBS.get(b.id); if (!v) return J({ ok: false }, 404);
      const o = JSON.parse(v); o.fired = (o.fired || []).concat((b.keys || []).map(String)).slice(-300); await env.SUBS.put(b.id, JSON.stringify(o));
      return J({ ok: true });
    }
    if (u.pathname === '/gone' && req.method === 'POST') {   // the engine removes dead subscriptions (410 from the push service)
      if (!(await keyOk(req, env))) return J({ ok: false }, 403);
      const b = await req.json(); for (const id of (b.ids || []).slice(0, 500)) if (typeof id === 'string' && id.startsWith('s:')) await env.SUBS.delete(id);
      return J({ ok: true });
    }
    return J({ ok: true, name: 'WOLF Trade push' });
  }
};
