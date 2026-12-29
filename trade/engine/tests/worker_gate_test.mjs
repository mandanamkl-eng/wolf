// Push worker, security (19 Dec 2026): only phones with WOLF access may register alerts or use the eToro bridge;
// real-money buys have hard limits per order and per day and need a confirmed amount (and a confirmed "no stop").
import W from '../push/worker.js';
const kv = new Map(); let kvFail = false;
const mkEnv = (x = {}) => ({ READ_KEY: 'k', SUBS: { get: async k => kv.get(k) ?? null, put: async (k, v) => { if (kvFail) throw new Error('kv'); kv.set(k, v) }, delete: async k => kv.delete(k),
  list: async ({ prefix }) => ({ keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) }, ...x });
let env = mkEnv();
// the WOLF server (gate): GOOD* keys have access, DOWN* = server does not answer, everything else = 401
let gateCalls = 0, gateMode = 'up';
globalThis.__gateFetch = async (url, o) => { gateCalls++; const k = (o.headers.Authorization || '').slice(7);
  if (gateMode === 'down' || k.startsWith('DOWN')) throw new Error('net');
  if (gateMode === '500') return new Response('x', { status: 500 });
  if (k.startsWith('GOOD')) return new Response(JSON.stringify({ ok: true, role: 'user', name: 'T', id: 'id-' + k.slice(4, 8) }), { status: 200 });
  return new Response('{"ok":false}', { status: 401 }) };
let sent = [], reply = { status: 200, body: { orderId: 77 } };
globalThis.__etoroFetch = async (url, o) => { sent.push({ url, body: o.body ? JSON.parse(o.body) : null, rid: o.headers['x-request-id'] }); return new Response(JSON.stringify(reply.body), { status: reply.status }) };
const K = n => (n + '-' + 'x'.repeat(30));
let ipN = 0;
const post = async (path, body, hdr = {}) => { const r = await W.fetch(new Request('https://w' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.' + (ipN++ % 250), ...hdr }, body: JSON.stringify(body) }), env); return [r.status, await r.json()] };
const et = (b, e = env) => { env = e; return post('/etoro', b, { 'X-Etoro-Api': 'A', 'X-Etoro-User': 'U' }) };
const subs = async () => (await (await W.fetch(new Request('https://w/subs', { headers: { 'X-Key': 'k' } }), env)).json()).subs;
let P = 0, F = 0; const ok = (c, m) => { if (c) P++; else { F++; console.log('FAIL', m) } };
const sub = e => ({ endpoint: 'https://push.example/' + e, keys: { p256dh: 'p', auth: 'a' } });

// ---- /sub behind the phone lock
let [s, j] = await post('/sub', { sub: sub(1) }); ok(s === 401, 'no key: not registered ' + s);
[s, j] = await post('/sub', { sub: sub(1), dk: K('BAD1') }); ok(s === 401 && (await subs()).length === 0, 'unknown key: not registered');
[s, j] = await post('/sub', { sub: sub(1), dk: K('GOODaaaa') }); ok(s === 200 && j.ok, 'approved phone registered');
let L = await subs(); ok(L.length === 1 && L[0].dev === 'id-aaaa', 'phone id kept with the registration: ' + L[0].dev);
ok(!JSON.stringify([...kv.values()]).includes('GOODaaaa'), 'the device key itself is never stored');
const n0 = gateCalls; await post('/sub', { sub: sub(1), dk: K('GOODaaaa') }); ok(gateCalls === n0 + 1, 'access is asked every time: access taken back counts at once');
[s] = await post('/sub', { sub: sub(2), dk: K('DOWNbbbb') }); L = await subs(); ok(s === 503 && L.length === 1, 'server down: a new phone is not registered');
[s] = await post('/sub', { sub: sub(1), dk: K('GOODbbbb') }); ok(s === 403 && (await subs())[0].dev === 'id-aaaa', 'another phone cannot take over a registration');
{ const k = 's:nodev'; kv.set(k, 'x'); kv.delete(k); const h = [...kv.keys()].find(x => x.startsWith('s:')), o = JSON.parse(kv.get(h)); delete o.dev; kv.set(h, JSON.stringify({ ...o, own: [{ id: 'S|MU|abc', t: 'MU', px: 100 }], fired: ['S|MU|abc|tp|x'] }));
  [s] = await post('/sub', { sub: sub(1), dk: K('GOODaaaa'), own: [{ id: 'S|MU|abc', t: 'MU', px: 100, tp: 5 }], np: { turn: true } }); const o2 = JSON.parse(kv.get(h)); ok(s === 200 && o2.dev === 'id-aaaa' && o2.fired.length === 1 && o2.np.turn === true, 'a registration of today (no id) gets its id at the next opening and keeps what was already said: ' + JSON.stringify(o2.fired)) }
kv.set('s:old', JSON.stringify({ sub: sub(3), dev: 'id-keep' })); 
[s] = await post('/sub', { sub: sub(1), dk: K('DOWNaaaa') }); L = await subs(); ok(s === 503 && L.find(x => x.sub.endpoint.endsWith('/1')).dev === 'id-aaaa', 'server down on a later sync: the registration stays as it was');
ok((await W.fetch(new Request('https://w/subs', { headers: { 'X-Key': 'wrong' } }), env)).status === 403, '/subs needs the engine key');
[s] = await post('/gone', { ids: ['cap:x', 's:old'] }, { 'X-Key': 'k' }); ok(!kv.has('s:old'), '/gone removes only registrations');
// ---- /etoro behind the phone lock
[s, j] = await et({ op: 'portfolio' }); ok(s === 401 && j.status === 403 && sent.length === 0, 'eToro bridge: no key, nothing sent');
[s, j] = await et({ op: 'portfolio', dk: K('BAD2') }); ok(s === 401 && sent.length === 0, 'eToro bridge: unknown key, nothing sent');
[s, j] = await et({ op: 'portfolio', dk: K('GOODaaaa') }); ok(s === 200 && sent.length === 1, 'approved phone passes');
sent = []; [s, j] = await et({ op: 'close', dk: K('DOWNcccc'), args: { positionId: 5, instrumentId: 9 } }); ok(s === 200 && sent.length === 1, 'server down: SELL still goes through');
sent = []; [s, j] = await et({ op: 'buy', dk: K('DOWNcccc'), args: { instrumentId: 9, amount: 50, stopLossRate: 10 } }); ok(s === 503 && j.status === 503 && sent.length === 0 && /Nothing was sent/.test(j.data.errorMessage), 'server down: BUY is not sent, clear message');
// ---- demo buy: no confirm needed, sanity limit only
sent = []; [s, j] = await et({ op: 'buy', dk: K('GOODaaaa'), args: { instrumentId: 9, amount: 500 } }); ok(s === 200 && sent.length === 1, 'demo buy passes');
[s, j] = await et({ op: 'buy', dk: K('GOODaaaa'), args: { instrumentId: 9, amount: 200000 } }); ok(s === 400, 'demo: absurd amount refused');
// ---- real buy: switched off, whatever is confirmed and whatever the worker settings say; selling real money always works
for (const e of [mkEnv(), mkEnv({ GATE_ENFORCE: '0', ETORO_MAX_ORDER_USD: '1000000' })]) { sent = []; [s, j] = await et({ env: 'real', op: 'buy', dk: K('GOODreal'), args: { instrumentId: 9, amount: 10, confirmAmount: 10, stopLossRate: 5 } }, e); ok(s === 403 && j.error === 'real_disabled' && !sent.length && /Nothing was sent/.test(j.data.errorMessage), 'real buy refused') }
env = mkEnv(); for (const k of ['GOODreal', 'DOWNreal']) { sent = []; [s] = await et({ env: 'real', op: 'close', dk: K(k), args: { positionId: 5, instrumentId: 9 } }); ok(s === 200 && sent.length === 1, 'real SELL works: ' + k) }
[s] = await et({ env: 'real', op: 'close', dk: K('BADreal'), args: { positionId: 5, instrumentId: 9 } }); ok(s === 401, 'a phone without access does not use the bridge');
// ---- brake: 7th buy within a minute from one phone
env = mkEnv(); let last = 0; for (let i = 0; i < 8; i++) [last, j] = await et({ op: 'buy', dk: K('GOODfast'), args: { instrumentId: 9, amount: 5 } }); ok(last === 429 && j.status === 429, 'buy brake: ' + last);
// ---- the old switch GATE_ENFORCE=0 opens nothing any more
env = mkEnv({ GATE_ENFORCE: '0' }); sent = []; [s, j] = await et({ op: 'portfolio' }); ok(s === 401 && !sent.length, 'old switch: still no access without a key');
console.log(`worker gate + limits: ${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
