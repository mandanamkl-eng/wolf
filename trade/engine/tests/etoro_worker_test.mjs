// eToro bridge in the push worker: only allowed operations, right paths for demo/real, keys passed on and never stored.
import W from '../push/worker.js';
globalThis.__gateFetch = async () => new Response(JSON.stringify({ ok: true, id: 'test-phone' }), { status: 200 });   // this phone has access; the lock itself: worker_gate_test.mjs
const kv = new Map(); const env = { READ_KEY: 'k', SUBS: { get: async k => kv.get(k) ?? null, put: async (k, v) => kv.set(k, v), delete: async k => kv.delete(k), list: async () => ({ keys: [], list_complete: true }) } };
let last = null, reply = { status: 200, body: { ok: 1 } };
globalThis.__etoroFetch = async (url, o) => { last = { url, ...o, body: o.body ? JSON.parse(o.body) : null }; return new Response(JSON.stringify(reply.body), { status: reply.status, headers: reply.headers || {} }) };
const call = async (b, keys = true, method = 'POST') => {
  const h = { 'Content-Type': 'application/json' }; if (keys) { h['X-Etoro-Api'] = 'APIKEY'; h['X-Etoro-User'] = 'USERKEY' }
  last = null; const r = await W.fetch(new Request('https://w/etoro', { method, headers: h, body: JSON.stringify({ dk: 'k'.repeat(30), ...b }) }), env); return [r.status, await r.json(), r];
};
let P = 0, F = 0; const ok = (c, m) => { if (c) P++; else { F++; console.log('FAIL', m) } };
const E = 'https://public-api.etoro.com';
// CORS allows the key headers
let r = await W.fetch(new Request('https://w/etoro', { method: 'OPTIONS' }), env);
ok(/X-Etoro-Api/.test(r.headers.get('Access-Control-Allow-Headers')) && r.headers.get('Access-Control-Allow-Origin') === 'https://mandanamkl-eng.github.io', 'CORS');
// no keys -> refused, nothing sent
let [s, j] = await call({ op: 'portfolio' }, false); ok(s === 400 && last === null, 'no keys refused');
// unknown op / bad args -> refused, nothing sent
for (const b of [{ op: 'withdraw' }, { op: 'buy', args: { instrumentId: 0, amount: 10 } }, { op: 'buy', args: { instrumentId: 5, amount: -3 } }, { op: 'buy', args: { instrumentId: 5 } }, { op: 'find', args: { symbol: 'A B;drop' } }, { op: 'close', args: { positionId: 1 } }, { op: 'order', args: {} }, { op: 'x/../../' }]) {
  [s] = await call(b); ok(s === 400 && last === null, 'refused ' + JSON.stringify(b)) }
// find
[s, j] = await call({ op: 'find', args: { symbol: 'pru' } }); ok(last.url === E + '/api/v2/market-data/instruments?symbols=PRU' && last.method === 'GET', 'find url ' + last.url);
ok(last.headers['x-api-key'] === 'APIKEY' && last.headers['x-user-key'] === 'USERKEY' && /^[0-9a-f-]{36}$/.test(last.headers['x-request-id']), 'keys + request id passed');
ok(j.ok && j.status === 200 && j.data.ok === 1, 'reply wrapped');
[s, j] = await call({ op: 'search', args: { query: 'BRK.B' } }); ok(last.url === E + '/api/v2/market-data/instruments/search?limit=10&query=BRK.B', 'search url');
// buy demo (default) and real
const rid = '11111111-2222-4333-8444-555555555555';
[s, j] = await call({ op: 'buy', args: { instrumentId: 1234, amount: 100.456, stopLossRate: 99.88, rid } });
ok(last.url === E + '/api/v2/trading/execution/demo/orders' && last.method === 'POST', 'demo buy path (default)');
ok(JSON.stringify(last.body) === JSON.stringify({ action: 'open', transaction: 'buy', instrumentId: 1234, orderType: 'mkt', leverage: 1, amount: 100.46, orderCurrency: 'usd', stopLossRate: 99.88, stopLossType: 'fixed' }), 'buy body ' + JSON.stringify(last.body));
ok(last.headers['x-request-id'] === rid, 'idempotency id kept');
[s, j] = await call({ env: 'real', op: 'buy', args: { instrumentId: 1234, amount: 50, confirmAmount: 50, stopLossRate: 9 } });
ok(s === 403 && last === null && j.error === 'real_disabled', 'real buys are switched off, nothing sent');
[s, j] = await call({ op: 'buy', args: { instrumentId: 1234, amount: 50, leverage: 20, transaction: 'sellShort' } });
ok(last.body.leverage === 1 && last.body.transaction === 'buy' && !('stopLossRate' in last.body), 'never leverage, never short, no stop when none given');
// order lookup
[s, j] = await call({ op: 'order', args: { orderId: 987654 } }); ok(last.url === E + '/api/v2/trading/info/demo/orders:lookup?orderId=987654', 'demo lookup');
[s, j] = await call({ env: 'real', op: 'order', args: { orderId: 987654 } }); ok(last.url === E + '/api/v2/trading/info/orders:lookup?orderId=987654', 'real lookup');
// close: demo uses InstrumentID, real uses InstrumentId
[s, j] = await call({ op: 'close', args: { positionId: 555, instrumentId: 1234 } });
ok(last.url === E + '/api/v1/trading/execution/demo/market-close-orders/positions/555' && JSON.stringify(last.body) === '{"InstrumentID":1234,"UnitsToDeduct":null}', 'demo close');
[s, j] = await call({ env: 'real', op: 'close', args: { positionId: 555, instrumentId: 1234 } });
ok(last.url === E + '/api/v1/trading/execution/market-close-orders/positions/555' && JSON.stringify(last.body) === '{"InstrumentId":1234,"UnitsToDeduct":null}', 'real close');
[s, j] = await call({ op: 'closeinfo', args: { orderId: 42 } }); ok(last.url === E + '/api/v1/trading/info/demo/close-orders/42', 'demo closeinfo');
[s, j] = await call({ env: 'real', op: 'closeinfo', args: { orderId: 42 } }); ok(last.url === E + '/api/v1/trading/info/real/close-orders/42', 'real closeinfo');
[s, j] = await call({ op: 'portfolio' }); ok(last.url === E + '/api/v1/trading/info/demo/portfolio', 'demo portfolio');
[s, j] = await call({ env: 'real', op: 'portfolio' }); ok(last.url === E + '/api/v1/trading/info/real/portfolio', 'real portfolio');
// errors are passed through
reply = { status: 401, body: { title: 'Unauthorized' } }; [s, j] = await call({ op: 'portfolio' }); ok(!j.ok && j.status === 401 && j.data.title === 'Unauthorized', '401 passed');
reply = { status: 429, body: {}, headers: { 'Retry-After': '30' } }; [s, j] = await call({ op: 'portfolio' }); ok(j.status === 429 && j.retry === '30', '429 + retry');
reply = { status: 500, body: 'oops' }; [s, j] = await call({ op: 'portfolio' }); ok(!j.ok && j.status === 500, 'non-json');
globalThis.__etoroFetch = async () => { throw new Error('down') }; [s, j] = await call({ op: 'portfolio' }); ok(s === 502 && j.error === 'network', 'network down');
// keys never stored
ok(kv.size === 0, 'nothing stored, no key');
console.log(`etoro worker: ${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
