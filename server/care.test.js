'use strict';
// Faults and sealed backups (care in server/vault.js) through the real relay server. No network, temp folders only.  node care.test.js
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wolfcare-'));
process.env.GATE_FILE = path.join(tmp, 'gate.json'); process.env.DATA_DIR = path.join(tmp, 'data'); process.env.TV_FILE = path.join(tmp, 'tv.json'); process.env.CARE_DIR = path.join(tmp, 'care');
process.env.ALLOW_ORIGINS = 'https://app.example';
const gate = require('./gate'), relay = require('./relay');
let P = 0, F = 0; const ok = (c, m) => { if (c) P++; else { F++; console.log('FAIL', m); } };
(async () => {
  const own = gate.join(gate.makeInvite('Owner', 'owner').code, 'ua', '1.1.1.1')[1].token, a = gate.join(gate.makeInvite('Ali').code, 'ua', '1.1.1.2')[1].token, b = gate.join(gate.makeInvite('Sara').code, 'ua', '1.1.1.3')[1].token;
  await new Promise(r => relay.server.listen(0, '127.0.0.1', r)); const port = relay.server.address().port;
  const call = (op, body, k, h = {}) => new Promise((res, rej) => { const r = http.request({ host: '127.0.0.1', port, path: '/care/' + op, method: h.method || 'POST', headers: { ...(k ? { Authorization: 'Bearer ' + k } : {}), ...(h.origin ? { Origin: h.origin } : {}) } }, x => { let t = ''; x.on('data', c => t += c); x.on('end', () => { let j = null; try { j = JSON.parse(t); } catch (e) { } res({ s: x.statusCode, j, t }); }); }); r.on('error', rej); r.end(typeof body === 'string' ? body : JSON.stringify(body || {})); });
  const f = (m, n = 1) => ({ e: [{ k: 'fault', m, b: '1798143901', p: 'Trade', n, t: 1 }] });
  ok((await call('err', f('x'))).s === 401, 'no key, no report'); ok((await call('err', f('x'), a, { origin: 'https://evil.example' })).s === 403, 'foreign page refused'); ok((await call('err', '', a, { method: 'GET' })).s === 405, 'GET refused');
  ok((await call('err', '{bad', a)).s === 400, 'broken text refused'); ok((await call('err', 'x'.repeat(40000), a).catch(() => ({ s: 413 }))).s === 413, 'too big refused');
  await call('err', f('null is not an object index.html:10', 3), a); await call('err', f('null is not an object index.html:10', 5), a); await call('err', f('null is not an object index.html:10', 2), b); await call('err', f('see https://x.y/z?k=1 of me@mail.com'), b);
  ok((await call('list', {}, a)).s === 403, 'a normal phone does not read the list'); let r = await call('list', {}, own);
  ok(r.s === 200 && r.j.e.length === 2, 'two different faults'); const x = r.j.e.find(e => /null/.test(e.m)); ok(x.n === 7 && x.who.join() === 'Ali,Sara', 'counts of both phones, with their names ' + JSON.stringify(x)); ok(r.j.e.some(e => e.m === 'see (address) of (mail)'), 'address and mail are cut');
  const T = { k: 'fault', m: 'Test report at 13:45, nothing is wrong', b: '1798144750', n: 1 }; await call('err', { e: [T] }, a); const real = (await call('list', {}, own)).j.e.filter(x => x.m !== T.m), n0 = real.length;
  ok((await call('drop', { m: T.m, b: T.b }, a)).s === 403, 'only the owner removes a test report'); ok(n0 > 0 && (await call('drop', { m: real[0].m, b: real[0].b }, own)).j.n === 0, 'a real fault cannot be removed one by one');
  ok((await call('drop', { m: T.m, b: T.b }, own)).j.n === 1 && (await call('list', {}, own)).j.e.length === n0, 'a test report goes, the faults stay');
  ok((await call('clear', {}, a)).s === 403 && (await call('clear', {}, own)).s === 200 && (await call('list', {}, own)).j.e.length === 0, 'only the owner empties it');
  // sealed backups
  const id = 'a'.repeat(64), id2 = 'b'.repeat(64), good = t => ({ app: 'WOLF Trade', sealed: 1, v: 1798143901, at: '2026-12-29T17:00:00.000Z', it: 600000, salt: Buffer.alloc(16, 200).toString('base64'), iv: Buffer.alloc(12, 201).toString('base64'), ct: Buffer.from([...Buffer.from(t), ...Array(20).fill(0xf3)]).toString('base64') }), S = t => JSON.stringify(good(t));
  ok((await call('get', { id }, a)).s === 404, 'nothing yet'); ok((await call('put', { id, blob: JSON.stringify({ app: 'WOLF Trade', data: { wt_pos: '{}' } }) }, a)).s === 400, 'an open backup is never taken');
  for (const [m, blob] of [['open trades beside the lock', { app: 'WOLF Trade', sealed: 1, ct: 'x', data: { wt_pos: 'my trades' } }], ['open trades as the locked part', { sealed: 1, ct: { plain: 'trades' } }], ['a full lock with data beside it', { ...good('1'), data: { wt_pos: '1' } }],
    ['a note in the time', { ...good('1'), at: 'I own 10 NVDA' }], ['a missing part', { ...good('1'), salt: undefined }], ['words as locked text', { ...good('1'), ct: Buffer.from('{"wt_pos":"10 NVDA at 120"}').toString('base64') }], ['words not in base64', { ...good('1'), ct: 'my trades: 10 NVDA' }], ['a list', [good('1')]], ['nothing', null]])
    ok((await call('put', { id, blob: JSON.stringify(blob) }, a)).s === 400, 'refused: ' + m);
  ok((await call('put', { id, blob: S('1').replace('{', '{"app":"I own NVDA",') }, a)).s === 400 && (await call('put', { id, blob: S('1') + ' ' }, a)).s === 400, 'refused: a doubled name, added spaces'); ok((await call('get', { id }, a)).s === 404, 'none of these was stored');
  for (const x of ['null', '[1]', '7', '"a"']) for (const o of ['err', 'put', 'get']) ok((await call(o, x, a)).s === 400, 'body ' + x + ' to ' + o + ' is a plain 400'); ok((await call('err', '{"e":[null,{},7,{"m":{}}]}', a)).s === 200, 'odd rows in the list are skipped');
  ok((await call('put', { id: '../x', blob: S('1') }, a)).s === 400, 'bad place refused'); ok((await call('put', { id, blob: S('1') }, a)).s === 200, 'saved'); r = await call('get', { id }, b); ok(r.s === 200 && r.j.blob === S('1'), 'the second phone gets it');
  await call('put', { id: id2, blob: S('2') }, a); ok((await call('get', { id }, a)).s === 404 && (await call('get', { id: id2 }, a)).j.blob === S('2'), 'a new code replaces the old copy of the phone');
  gate.ownerApi(gate.deviceByToken(own), 'revoke', { id: gate.deviceByToken(b).id }); ok((await call('get', { id: id2 }, b)).s === 401, 'a phone without access gets nothing');
  let c = 0; for (let i = 0; i < 70; i++) c = (await call('get', { id: i.toString(16).padStart(64, '0') }, a)).s; ok(c === 429, 'guessing is braked');
  console.log(`care: ${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
})();
