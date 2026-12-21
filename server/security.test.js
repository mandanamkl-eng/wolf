'use strict';
// Security hardening tests (19 Dec 2026). Run: node security.test.js   (no network, temp folders only)
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wolfsec-'));
process.env.GATE_FILE = path.join(tmp, 'gate.json'); process.env.DATA_DIR = path.join(tmp, 'data'); process.env.TV_FILE = path.join(tmp, 'tv.json');
process.env.ALLOW_ORIGINS = 'https://app.example'; process.env.RATE_PER_MIN = '40'; process.env.GATE_JOIN_MAX_HOUR = '25';
const gate = require('./gate'), vault = require('./vault'), relay = require('./relay');
let P = 0, F = 0; const ok = (c, m) => { if (c) P++; else { F++; console.log('FAIL', m); } };
const req = (port, p, o = {}) => new Promise((res, rej) => {
  const r = http.request({ host: '127.0.0.1', port, path: p, method: o.method || 'GET', headers: o.headers || {} }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => res({ s: x.statusCode, h: x.headers, b })); });
  r.on('error', rej); r.end(o.body || '');
});
(async () => {
  // ---- gate: caller address = LAST X-Forwarded-For entry
  ok(gate.ipOf({ headers: { 'x-forwarded-for': '1.1.1.1, 9.9.9.9' }, socket: {} }) === '9.9.9.9', 'ip = last forwarded');
  ok(gate.ipOf({ headers: {}, socket: { remoteAddress: '7.7.7.7' } }) === '7.7.7.7', 'ip = socket when no header');
  // ---- gate: join, tickets, revoke
  const oc = gate.makeInvite('Owner', 'owner').code, [s1, own] = gate.join(oc, 'ua', '5.5.5.5'); ok(s1 === 200 && own.role === 'owner', 'owner joined');
  const uc = gate.makeInvite('Ali').code, [, usr] = gate.join(uc, 'ua', '5.5.5.6');
  const ud = gate.deviceByToken(usr.token);
  const tk = gate.makeTicket(ud); ok(gate.useTicket(tk) === ud.id, 'ticket works once'); ok(gate.useTicket(tk) === '', 'ticket is used up');
  ok(gate.useTicket('nope') === '', 'unknown ticket refused');
  ok(gate.activeIds().length === 2 && gate.activeId(ud.id), 'two active phones');
  const tk2 = gate.makeTicket(ud); gate.ownerApi(gate.deviceByToken(own.token), 'revoke', { id: ud.id });
  ok(gate.useTicket(tk2) === '', 'ticket of a phone that lost access is refused'); ok(!gate.activeId(ud.id) && gate.activeIds().length === 1, 'revoked phone not active');
  gate.ownerApi(gate.deviceByToken(own.token), 'allow', { id: ud.id });
  // ---- gate: total brake (attacker changes address for every guess)
  let last = 0; for (let i = 0; i < 30; i++) last = gate.join('AAAAA-AAAA' + (i % 9), 'ua', '10.0.0.' + i)[0];
  ok(last === 429, 'total brake after 25 wrong codes from 25 addresses: ' + last);
  ok(gate.join(gate.makeInvite('X').code, 'ua', '10.9.9.9')[0] === 429, 'brake also holds a right code while it is on');
  // ---- http
  fs.mkdirSync(path.join(tmp, 'data', 'trade'), { recursive: true }); fs.writeFileSync(path.join(tmp, 'data', 'trade', 'elc.json'), JSON.stringify({ at: 'x', big: 'y'.repeat(5000) }));
  vault.init();
  await new Promise(r => relay.server.listen(0, '127.0.0.1', r)); const port = relay.server.address().port;
  const A = { Authorization: 'Bearer ' + usr.token }, AO = { Authorization: 'Bearer ' + own.token };
  let r = await req(port, '/health'); ok(r.s === 200 && r.b === '{"ok":true}', 'public /health says only ok: ' + r.b);
  ok(r.h['x-content-type-options'] === 'nosniff' && r.h['x-frame-options'] === 'DENY' && /max-age/.test(r.h['strict-transport-security']) && /default-src 'none'/.test(r.h['content-security-policy']), 'safety headers');
  r = await req(port, '/health', { headers: A }); ok(r.b === '{"ok":true}', 'a normal phone gets no details');
  r = await req(port, '/health', { headers: AO }); ok(/open_trades/.test(r.b), 'owner phone gets the full status');
  r = await req(port, '/'); ok(!/gate|vault|data/.test(r.b), 'root lists no endpoints');
  // CORS
  r = await req(port, '/data/trade/elc.json', { headers: { ...A, Origin: 'https://evil.example' } }); ok(r.s === 403 && !r.h['access-control-allow-origin'], 'foreign web page refused');
  r = await req(port, '/data/trade/elc.json', { headers: { ...A, Origin: 'http://localhost:3000' } }); ok(r.s === 403, 'localhost page refused by default');
  r = await req(port, '/data/trade/elc.json', { headers: { ...A, Origin: 'https://app.example' } }); ok(r.s === 200 && r.h['access-control-allow-origin'] === 'https://app.example', 'app origin allowed');
  // ETag / 304
  const tag = r.h.etag; ok(/^W\/"/.test(tag) && /private/.test(r.h['cache-control']) && /no-cache/.test(r.h['cache-control']) && r.b.length > 5000, 'ETag + private,no-cache: ' + tag);
  r = await req(port, '/data/trade/elc.json', { headers: { ...A, 'If-None-Match': tag } }); ok(r.s === 304 && r.b === '', '304 when not changed');
  r = await req(port, '/data/trade/elc.json', { headers: { ...A, 'If-None-Match': tag.replace(/"$/, '-gzip"') } }); ok(r.s === 304, '304 with the -gzip suffix the front server adds');
  r = await req(port, '/data/trade/elc.json', { headers: { ...A, 'If-Modified-Since': new Date(Date.now() + 5000).toUTCString() } }); ok(r.s === 304, '304 by date');
  r = await req(port, '/data/trade/elc.json', { headers: { 'If-None-Match': tag } }); ok(r.s === 401, 'no key = 401, never a 304');
  r = await req(port, '/data/trade/elc.json?k=' + usr.token); ok(r.s === 401, 'key in the address is no longer accepted for data');
  gate.ownerApi(gate.deviceByToken(own.token), 'revoke', { id: ud.id });
  r = await req(port, '/data/trade/elc.json', { headers: { ...A, 'If-None-Match': tag } }); ok(r.s === 401 && /no-store/.test(r.h['cache-control']), 'phone that lost access = 401 even with a matching ETag');
  gate.ownerApi(gate.deviceByToken(own.token), 'allow', { id: ud.id });
  fs.writeFileSync(path.join(tmp, 'data', 'trade', 'elc.json'), JSON.stringify({ at: 'z' })); vault.scan();
  r = await req(port, '/data/trade/elc.json', { headers: { ...A, 'If-None-Match': tag } }); ok(r.s === 200 && r.h.etag !== tag, 'changed file = 200 with a new ETag');
  r = await req(port, '/data/trade/..%2f..%2fgate.json', { headers: A }); ok(r.s === 404, 'path escape refused');
  r = await req(port, '/data/trade/%E0%A4%A', { headers: A }); ok(r.s === 404, 'broken address does not crash');
  // ticket endpoint + vault devices needs the GitHub job
  r = await req(port, '/gate/ticket', { method: 'POST', headers: { ...A, 'Content-Type': 'application/json' }, body: '{}' }); ok(r.s === 200 && JSON.parse(r.b).ticket.length > 20, 'ticket endpoint');
  r = await req(port, '/gate/ticket', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); ok(r.s === 401, 'no ticket without a key');
  r = await req(port, '/vault/devices'); ok(r.s === 401, 'device list only for the GitHub job');
  // rate limit (40 per minute in this test)
  let n429 = 0; for (let i = 0; i < 60; i++) { r = await req(port, '/health'); if (r.s === 429) n429++; }
  ok(n429 >= 15, 'flood is braked: ' + n429 + ' of 60 refused');
  ok(relay.limited('8.8.8.8', 2, 1000) === false && relay.limited('8.8.8.8', 2, 1001) === false && relay.limited('8.8.8.8', 2, 1002) === true && relay.limited('8.8.8.8', 2, 70000) === false, 'brake window resets after a minute');
  // permanent codes (21 Dec 2026): reusable, several phones, limit, revoke, never owner from the app
  gate._reset();
  const pc = gate.makeInvite('Husband', 'user', { perm: true });
  ok(/^[A-Z0-9]{6}-[A-Z0-9]{6}$/.test(pc.code) && pc.perm, 'permanent code is 12 letters (fits the old code box)');
  const j1 = gate.join(pc.code, 'phone1', '7.7.7.1'), j2 = gate.join(pc.code, 'phone2', '7.7.7.2');
  ok(j1[0] === 200 && j2[0] === 200 && j1[1].token !== j2[1].token && j1[1].role === 'user', 'permanent code works again and again, each phone gets its own key');
  ok(gate.allowed(j1[1].token) && gate.allowed(j2[1].token), 'both phones have access');
  const more = []; for (let i = 3; i <= 7; i++) more.push(gate.join(pc.code, 'phone' + i, '7.7.7.' + i));
  ok(more.every(r => r[0] === 200), 'a 6th and 7th join is allowed');
  ok(!gate.allowed(j1[1].token) && gate.allowed(more[4][1].token), 'at most 5 phones at once: the least recently used one is locked');
  const og = gate.makeInvite('Owner', 'owner'), [, ow] = gate.join(og.code, 'ownerphone', '7.8.8.8');
  const lst = gate.ownerApi(gate.deviceByToken(ow.token), 'list', {})[1];
  const pv = lst.invites.find(v => v.perm);
  ok(pv && pv.devices === 5, 'owner sees the permanent code with its phone count');
  const mk = gate.ownerApi(gate.deviceByToken(ow.token), 'invite', { name: 'Ali', perm: true })[1];
  ok(mk.ok && mk.perm && gate.join(mk.code, 'u', '7.9.9.9')[1].role === 'user', 'owner can make a permanent code from the app (user role only)');
  gate.ownerApi(gate.deviceByToken(ow.token), 'cancel', { id: pv.id });
  ok(!gate.allowed(more[4][1].token) && gate.join(pc.code, 'x', '7.7.7.99')[0] === 403, 'revoking the code locks every phone that used it and the code stops working');
  ok(gate.allowed(ow.token), 'the owner phone stays');
  relay.server.close(); relay.wss.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`server security: ${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
})().catch(e => { console.log('ERROR', e); process.exit(1); });
