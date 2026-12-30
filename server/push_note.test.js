'use strict';
// 30 Dec 2026: the server tells every open app at once that a signal file has changed. Run: node push_note.test.js   (no network, temp folders only)
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wolfnote-'));
process.env.GATE_FILE = path.join(tmp, 'gate.json'); process.env.DATA_DIR = path.join(tmp, 'data'); process.env.TV_FILE = path.join(tmp, 'tv.json');
const gate = require('./gate'), vault = require('./vault'), relay = require('./relay'), { WebSocket } = require('ws');
let P = 0, F = 0; const ok = (c, m) => { if (c) P++; else { F++; console.log('FAIL', m); } };
const S = ms => new Promise(r => setTimeout(r, ms));
let k = 0; const push = (files, prefix = 'trade') => {   // the same packet as a GitHub job sends
  const d = path.join(tmp, 'in' + k++); for (const [n, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, n)), { recursive: true }); fs.writeFileSync(path.join(d, n), t); }
  return vault.doPush(cp.execFileSync('tar', ['-czf', '-', '-C', d, '.']), prefix); };
(async () => {
  vault.init(); await new Promise(r => relay.server.listen(0, '127.0.0.1', r)); const port = relay.server.address().port;
  const phone = n => gate.join(gate.makeInvite(n, n === 'Owner' ? 'owner' : undefined).code, 'ua', '5.5.5.' + n.length)[1];
  const own = phone('Owner'), a = phone('Ali'), b = phone('Sara');
  const open = async t => { const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?t=` + gate.makeTicket(gate.deviceByToken(t.token))); ws.got = []; ws.on('message', x => { const m = JSON.parse(x); m.when = Date.now(); if (m.t === 'file') ws.got.push(m); }); ws.on('close', () => { ws.gone = true; }); ws.on('error', () => { });
    await new Promise((r, j) => { ws.on('open', r); setTimeout(() => j(new Error('no socket')), 5000); }); return ws; };
  const A = await open(a), B = await open(b); B.on('ping', () => { });
  let n = await push({ 'elc.json': '{"at":"1"}', 'px.json': '{}' }); await S(150);
  ok(n === 2 && A.got.length === 1 && B.got.length === 1, 'every open app hears of the new signal file once: ' + A.got.length + ' ' + B.got.length);
  const m = A.got[0] || { f: {} }; ok(Object.keys(m.f).join() === 'elc.json', 'only the signal file is named, not the prices file: ' + JSON.stringify(m.f));
  ok(!('d' in m) && JSON.stringify(m).length < 200, 'the message holds a name and a time, nothing else, and an older app finds no prices in it');
  const r = await fetch(`http://127.0.0.1:${port}/data/trade/elc.json`, { method: 'HEAD', headers: { Authorization: 'Bearer ' + a.token } }); ok(Date.parse(r.headers.get('last-modified')) === m.f['elc.json'], 'the time is the Last-Modified the app sees, so it does not read the file twice');
  await push({ 'elc.json': '{"at":"1"}' }); await S(100); ok(A.got.length === 1, 'the same content again: no message');
  await push({ 'px.json': '{"a":1}', 'news.json': '[]', 'c/KO.json': '{}' }); await S(100); ok(A.got.length === 1, 'other files: no message');
  await push({ 'elc.json': '{"at":"9"}' }, 'root'); await S(100); ok(A.got.length === 1, 'a file of the same name in another folder: no message');
  const t0 = Date.now(); let seen = ''; A.once('message', () => { seen = fs.readFileSync(path.join(tmp, 'data/trade/dips.json'), 'utf8') + fs.readFileSync(path.join(tmp, 'data/trade/m4.json'), 'utf8'); });
  await push({ 'live.json': '{"at":"2"}', 'm4.json': '{"at":"2"}', 'dips.json': '{"ok":true}' }); await S(100);
  ok(A.got.length === 2 && Object.keys(A.got[1].f).sort().join() === 'dips.json,live.json,m4.json', 'three files in one upload: one message'); ok(seen === '{"ok":true}{"at":"2"}', 'the message comes when every file stands in its place');
  console.log('upload to message', A.got[1] && A.got[1].when - t0, 'ms');
  gate.ownerApi(gate.deviceByToken(own.token), 'revoke', { id: gate.deviceByToken(b.token).id });
  await push({ 'elc.json': '{"at":"3"}' }); await S(200); ok(B.got.length === 2 && B.gone, 'a phone whose access was taken back hears nothing and is cut off'); ok(A.got.length === 3, 'the others hear it');
  A.terminate(); await S(50); await push({ 'elc.json': '{"at":"4"}' }); ok(fs.readFileSync(path.join(tmp, 'data/trade/elc.json'), 'utf8') === '{"at":"4"}', 'nobody there: the upload works as before');
  vault.watch(() => { throw new Error('test'); }); const er = console.error; console.error = () => { }; n = await push({ 'elc.json': '{"at":"5"}' }).catch(() => -1); console.error = er; ok(n === 1, 'a fault while telling never stops an upload');
  let bad = 0; await vault.doPush(Buffer.from('no tar'), 'trade').catch(() => { bad = 1; }); ok(bad === 1, 'a broken upload is refused as before');
  relay.server.close(); relay.wss.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`push note: ${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });
