'use strict';
// node tvhook.test.js  -> TradingView alerts into WOLF: link, hook, app API, through the real relay HTTP server.
const os = require('os'), fs = require('fs'), path = require('path'), assert = require('assert');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tvh-'));
process.env.TV_FILE = path.join(tmp, 'tv.json');
process.env.GATE_FILE = path.join(tmp, 'gate.json');
process.env.DATA_DIR = path.join(tmp, 'data');
const gate = require('./gate');
const tv = require('./tvhook');
const { server } = require('./relay');

(async () => {
  // parse
  let p = tv.parse('{"sym":"{{ticker}}","price":1}');
  assert.equal(p.sym, '');                                  // unfilled placeholder is not a symbol
  p = tv.parse('{"ticker":"AAPL","exchange":"NASDAQ","close":"190.5","text":"RSI under 30, buy"}');
  assert.deepEqual([p.sym, p.px, p.side], ['NASDAQ:AAPL', 190.5, 'buy']);
  p = tv.parse('{"sym":"BINANCE:BTCUSDT","price":97000.5,"side":"sell"}');
  assert.deepEqual([p.sym, p.px, p.side], ['BINANCE:BTCUSDT', 97000.5, 'sell']);
  p = tv.parse('NVDA crossing 181.20 short alert');
  assert.deepEqual([p.sym, p.px, p.side], ['NVDA', 181.2, 'sell']);
  p = tv.parse('<script>alert(1)</script>');
  assert.equal(p.sym, '');

  // two phones
  const [, j1] = gate.join(gate.makeInvite('A', 'owner').code, 'ua', '1.1.1.1');
  const [, j2] = gate.join(gate.makeInvite('B').code, 'ua', '1.1.1.2');
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (pth, { tok, body, method, origin, raw, ctype } = {}) => {
    const h = {}; if (tok) h.Authorization = 'Bearer ' + tok; if (origin) h.Origin = origin; if (ctype) h['Content-Type'] = ctype;
    const r = await fetch(base + pth, { method: method || (body != null || raw != null ? 'POST' : 'GET'), headers: h, body: raw != null ? raw : body != null ? JSON.stringify(body) : undefined });
    const t = await r.text(); let j = null; try { j = JSON.parse(t) } catch (e) { }
    return { s: r.status, t, j };
  };

  assert.equal((await call('/tv/alerts')).s, 401);                              // no key
  assert.equal((await call('/tv/link', { body: {} })).s, 401);
  assert.equal((await call('/tv/alerts', { tok: j1.token, origin: 'https://evil.example' })).s, 403);
  let r = await call('/tv/alerts', { tok: j1.token, origin: 'https://mandanamkl-eng.github.io' });
  assert.equal(r.s, 200); assert.equal(r.j.linked, false);

  r = await call('/tv/link', { tok: j1.token, body: {} });
  assert.ok(r.j.ok && r.j.secret.length >= 40);
  const s1 = r.j.secret;
  assert.ok(!fs.readFileSync(process.env.TV_FILE, 'utf8').includes(s1));       // only the hash is stored

  assert.equal((await call('/tv/hook/' + 'x'.repeat(43), { raw: 'AAPL 1' })).s, 404);  // wrong secret
  assert.equal((await call('/tv/hook/' + s1)).s, 405);                                 // GET
  r = await call('/tv/hook/' + s1, { raw: '{"sym":"NASDAQ:AAPL","price":190.5,"text":"my RSI buy"}', ctype: 'application/json' });
  assert.equal(r.s, 200);
  r = await call('/tv/hook/' + s1, { raw: 'TSLA crossing 400', ctype: 'text/plain' });
  assert.equal(r.s, 200);

  r = await call('/tv/alerts', { tok: j1.token });
  assert.equal(r.j.linked, true); assert.equal(r.j.items.length, 2);
  assert.deepEqual(r.j.items.map(x => x.sym), ['NASDAQ:AAPL', 'TSLA']);
  assert.equal(r.j.items[0].side, 'buy');
  const since = r.j.items[0].at;
  r = await call('/tv/alerts?since=' + (since - 1), { tok: j1.token });
  assert.equal(r.j.items.length, 2);
  assert.equal((await call('/tv/alerts', { tok: j2.token })).j.items.length, 0);   // other phone sees nothing

  // new link: the old one stops
  const s2 = (await call('/tv/link', { tok: j1.token, body: {} })).j.secret;
  assert.equal((await call('/tv/hook/' + s1, { raw: 'AAPL 1' })).s, 404);
  assert.equal((await call('/tv/hook/' + s2, { raw: 'AAPL 1' })).s, 200);

  // rate limit
  let last = 0; for (let i = 0; i < 35; i++) last = (await call('/tv/hook/' + s2, { raw: 'AAPL ' + (i + 1) })).s;
  assert.equal(last, 429);

  // access taken back -> app API closed, and unlink stops the hook
  gate.ownerApi(gate.deviceByToken(j1.token), 'revoke', { id: j2.id });
  assert.equal((await call('/tv/alerts', { tok: j2.token })).s, 401);
  await call('/tv/unlink', { tok: j1.token, body: {} });
  tv._reset();
  assert.equal((await call('/tv/hook/' + s2, { raw: 'AAPL 1' })).s, 404);
  assert.equal((await call('/tv/alerts', { tok: j1.token })).j.linked, false);
  await call('/tv/clear', { tok: j1.token, body: {} });
  assert.equal((await call('/tv/alerts', { tok: j1.token })).j.items.length, 0);

  console.log('tvhook: all tests passed');
  server.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1) });
