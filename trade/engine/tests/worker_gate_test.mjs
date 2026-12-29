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
const n0 = gateCalls; await post('/sub', { sub: sub(1), dk: K('GOODaaaa') }); ok(gateCalls === n0, 'answer remembered for 5 minutes (no second question to the server)');
[s] = await post('/sub', { sub: sub(2), dk: K('DOWNbbbb') }); L = await subs(); ok(s === 200 && L.find(x => x.sub.endpoint.endsWith('/2')).dev === null, 'server down: stored without an id (the sender skips it)');
kv.set('s:old', JSON.stringify({ sub: sub(3), dev: 'id-keep' })); 
[s] = await post('/sub', { sub: sub(1), dk: K('DOWNaaaa') }); L = await subs(); ok(L.find(x => x.sub.endpoint.endsWith('/1')).dev === 'id-aaaa', 'server down on a later sync: the known id is kept');
ok((await W.fetch(new Request('https://w/subs', { headers: { 'X-Key': 'wrong' } }), env)).status === 403, '/subs needs the engine key');
[s] = await post('/gone', { ids: ['cap:x', 's:old'] }, { 'X-Key': 'k' }); ok(!kv.has('s:old'), '/gone removes only registrations');
// ---- /etoro behind the phone lock
[s, j] = await et({ op: 'portfolio' }); ok(s === 401 && j.status === 403 && sent.length === 0, 'eToro bridge: no key, nothing sent');
[s, j] = await et({ op: 'portfolio', dk: K('BAD2') }); ok(s === 401 && sent.length === 0, 'eToro bridge: unknown key, nothing sent');
[s, j] = await et({ op: 'portfolio', dk: K('GOODaaaa') }); ok(s === 200 && sent.length === 1, 'approved phone passes');
sent = []; [s, j] = await et({ op: 'close', dk: K('DOWNcccc'), args: { positionId: 5, instrumentId: 9 } }); ok(s === 200 && sent.length === 1, 'server down: SELL still goes through');
sent = []; [s, j] = await et({ op: 'buy', dk: K('DOWNcccc'), args: { instrumentId: 9, amount: 50, stopLossRate: 10 } }); ok(s === 503 && j.status === 403 && sent.length === 0 && /Nothing was sent/.test(j.data.errorMessage), 'server down: BUY is not sent, clear message');
// ---- demo buy: no confirm needed, sanity limit only
sent = []; [s, j] = await et({ op: 'buy', dk: K('GOODaaaa'), args: { instrumentId: 9, amount: 500 } }); ok(s === 200 && sent.length === 1, 'demo buy passes');
[s, j] = await et({ op: 'buy', dk: K('GOODaaaa'), args: { instrumentId: 9, amount: 200000 } }); ok(s === 400, 'demo: absurd amount refused');
// ---- real buy: limits
const real = (a, key = 'GOODreal') => et({ env: 'real', op: 'buy', dk: K(key), args: { instrumentId: 9, ...a } });
sent = []; [s, j] = await real({ amount: 100, stopLossRate: 10 }); ok(s === 400 && j.error === 'confirm' && j.status === 422 && sent.length === 0, 'real: amount not confirmed = not sent');
[s, j] = await real({ amount: 100, confirmAmount: 1000, stopLossRate: 10 }, 'GOODcnf1'); ok(j.error === 'confirm' && sent.length === 0, 'real: confirmed amount differs = not sent');
[s, j] = await real({ amount: 100, confirmAmount: 100 }, 'GOODcnf1'); ok(j.error === 'stop' && sent.length === 0, 'real: no stop and not confirmed = not sent');
[s, j] = await real({ amount: 100, confirmAmount: 100, noStopOk: true }); ok(s === 200 && sent.length === 1 && !sent[0].body.stopLossRate, 'real: no stop, confirmed = sent');
sent = []; [s, j] = await real({ amount: 2500, confirmAmount: 2500, stopLossRate: 10 }, 'GOODcnf1'); ok(j.error === 'cap' && sent.length === 0 && /\$2000/.test(j.data.errorMessage), 'real: over the per-order limit = not sent');
[s, j] = await real({ amount: 2000, confirmAmount: 2000, stopLossRate: 10 }); ok(s === 200 && sent.length === 1, 'real: exactly the limit passes');
[s, j] = await real({ amount: 2000, confirmAmount: 2000, stopLossRate: 10 }); ok(s === 200, 'real: second 2000 (total 4100)');
sent = []; [s, j] = await real({ amount: 1000, confirmAmount: 1000, stopLossRate: 10 }); ok(j.error === 'cap' && sent.length === 0 && /a day/.test(j.data.errorMessage), 'real: over the day total = not sent: ' + (j.data && j.data.errorMessage));
[s, j] = await real({ amount: 1000, confirmAmount: 1000, stopLossRate: 10 }, 'GOODzzzz'); ok(s === 200 && sent.length === 1, 'another phone has its own day total');
// same request id again (retry after an unclear answer) is not counted twice
const rid = '11111111-2222-4333-8444-555555555555';
[s, j] = await real({ amount: 400, confirmAmount: 400, stopLossRate: 10, rid }, 'GOODrrrr'); [s, j] = await real({ amount: 400, confirmAmount: 400, stopLossRate: 10, rid }, 'GOODrrrr');
ok(JSON.parse(kv.get([...kv.keys()].find(k => k.startsWith('cap:dev:id-rrrr')))).usd === 400, 'same request id counted once');
// a clear "no" from eToro gives the allowance back, an unclear answer does not
reply = { status: 400, body: { errorMessage: 'market closed' } }; [s, j] = await real({ amount: 300, confirmAmount: 300, stopLossRate: 10 }, 'GOODrrrr');
ok(JSON.parse(kv.get([...kv.keys()].find(k => k.startsWith('cap:dev:id-rrrr')))).usd === 400 && j.status === 400, 'eToro said no: allowance given back');
reply = { status: 502, body: {} }; [s, j] = await real({ amount: 300, confirmAmount: 300, stopLossRate: 10 }, 'GOODrrrr');
ok(JSON.parse(kv.get([...kv.keys()].find(k => k.startsWith('cap:dev:id-rrrr')))).usd === 700, 'unclear answer: stays counted');
reply = { status: 200, body: { orderId: 77 } };
// count limit: 6 buys a day
env = mkEnv({ ETORO_MAX_BUYS_DAY: '2', ETORO_MAX_ORDER_USD: '50', ETORO_MAX_DAY_USD: '1000' });
[s] = await real({ amount: 10, confirmAmount: 10, noStopOk: true }, 'GOODnnnn'); [s] = await real({ amount: 10, confirmAmount: 10, noStopOk: true }, 'GOODnnnn'); sent = [];
[s, j] = await real({ amount: 10, confirmAmount: 10, noStopOk: true }, 'GOODnnnn'); ok(j.error === 'cap' && sent.length === 0, 'third buy of the day refused when the limit is 2');
[s, j] = await real({ amount: 60, confirmAmount: 60, noStopOk: true }, 'GOODmmmm'); ok(j.error === 'cap', 'limits come from the worker settings');
// the day counter cannot be written = not sent
kvFail = true; sent = []; [s, j] = await real({ amount: 10, confirmAmount: 10, noStopOk: true }, 'GOODkkkk'); kvFail = false; ok(s === 503 && sent.length === 0, 'limit cannot be checked = not sent');
// selling real money is never limited
env = mkEnv(); sent = []; [s, j] = await et({ env: 'real', op: 'close', dk: K('GOODreal'), args: { positionId: 5, instrumentId: 9 } }); ok(s === 200 && sent.length === 1, 'real SELL is never limited');
// ---- brake: 7th buy within a minute from one phone
env = mkEnv(); let last = 0; for (let i = 0; i < 8; i++) [last, j] = await et({ op: 'buy', dk: K('GOODfast'), args: { instrumentId: 9, amount: 5 } }); ok(last === 429 && j.status === 429, 'buy brake: ' + last);
// ---- GATE_ENFORCE=0 keeps old app versions working (no key asked)
env = mkEnv({ GATE_ENFORCE: '0' }); sent = []; [s, j] = await et({ op: 'portfolio' }); ok(s === 200 && sent.length === 1, 'switch off = old behaviour');
[s, j] = await et({ env: 'real', op: 'buy', args: { instrumentId: 9, amount: 9000, confirmAmount: 9000, stopLossRate: 1 } }); ok(j.error === 'cap', 'the money limits hold even with the phone lock switched off');
console.log(`worker gate + limits: ${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
