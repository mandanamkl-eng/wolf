'use strict';
// Rooms tests (22 Dec 2026). Run: node rooms.test.js
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wolfrooms-'));
process.env.GATE_FILE = path.join(tmp, 'gate.json'); process.env.ACCT_FILE = path.join(tmp, 'accounts.json'); process.env.ROOMS_FILE = path.join(tmp, 'rooms.json'); process.env.DATA_DIR = path.join(tmp, 'data'); process.env.TV_FILE = path.join(tmp, 'tv.json');
process.env.RATE_PER_MIN = '1000'; delete process.env.MAIL_URL;
const gate = require('./gate'), A = require('./accounts'), R = require('./rooms');
let P = 0, F = 0; const ok = (c, m) => { if (c) P++; else { F++; console.log('FAIL', m); } };
const mkDev = (name, role) => { const c = gate.makeInvite(name, role).code, [, r] = gate.join(c, 'ua', '9.9.9.' + Math.floor(Math.random() * 200)); return { dev: gate.deviceByToken(r.token), token: r.token }; };
async function user(email, verify = true) {
  const d = mkDev(email); await A.signup(d.dev, { email, password: 'correct horse 1' }, '1.1.1.' + Math.floor(Math.random() * 200));
  if (verify) { const ob = fs.readFileSync(path.join(tmp, 'outbox.log'), 'utf8'), m = [...ob.matchAll(/#verify=([A-Za-z0-9_-]+)/g)].pop(); await A.verify({ token: m[1], password: 'correct horse 1' }, '2.2.2.' + Math.floor(Math.random() * 200)); }
  const [lc, j] = await A.login(d.dev, { email, password: 'correct horse 1' }, '3.3.3.' + Math.floor(Math.random() * 200), 'ua'); return { d, sess: j.session || j.token };
}
const srv = http.createServer((req, res) => R.handle(req, res, new URL(req.url, 'http://x')));
const call = (u, op, body, q) => new Promise(r => { const rq = http.request({ port: srv.address().port, path: '/rooms/' + op + (q || ''), method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + u.d.token, 'X-Wolf-Session': u.sess || '', 'Content-Type': 'application/json' } }, rs => { let s = ''; rs.on('data', c => s += c); rs.on('end', () => { let j = {}; try { j = JSON.parse(s) } catch (e) { } r([rs.statusCode, j]); }); }); if (body) rq.write(JSON.stringify(body)); rq.end(); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const a = await user('a@example.com'), b = await user('b@example.com'), c = await user('c@example.com'), d = await user('d@example.com'), un = await user('u@example.com', false);
  const own = mkDev('Owner', 'owner'); const ownU = await (async () => { await A.signup(own.dev, { email: 'o@example.com', password: 'correct horse 1' }, '1.2.3.4'); const ob = fs.readFileSync(path.join(tmp, 'outbox.log'), 'utf8'), m = [...ob.matchAll(/#verify=([A-Za-z0-9_-]+)/g)].pop(); await A.verify({ token: m[1], password: 'correct horse 1' }, '2.2.2.' + Math.floor(Math.random() * 200)); const [, j] = await A.login(own.dev, { email: 'o@example.com', password: 'correct horse 1' }, '3.3.3.9', 'ua'); return { d: own, sess: j.session || j.token } })();
  // access
  let [s, j] = await call({ d: a.d, sess: '' }, 'list'); ok(s === 401, 'no account session: refused');
  [s, j] = await call({ d: { token: 'x' }, sess: '' }, 'list'); ok(s === 401, 'unknown phone: refused');
  [s, j] = await call(a, 'list'); ok(s === 200 && j.rooms.length >= 5 && j.handle === '', 'list works, no handle yet');
  // handle
  [s, j] = await call(a, 'post', { room: 'macro', text: 'hello there' }); ok(s === 400 && j.need === 'handle', 'post needs a public name');
  [s, j] = await call(a, 'handle', { name: 'x' }); ok(s === 400, 'short name refused');
  [s, j] = await call(a, 'handle', { name: 'WOLF_official' }); ok(s === 400, 'reserved name refused for users');
  [s, j] = await call(a, 'handle', { name: 'Alice_1' }); ok(s === 200, 'name set');
  [s, j] = await call(b, 'handle', { name: 'alice_1' }); ok(s === 409, 'name unique, case-insensitive');
  await call(b, 'handle', { name: 'Bob' }); await call(c, 'handle', { name: 'Carol' }); await call(d, 'handle', { name: 'Dave' });
  [s, j] = await call(un, 'handle', { name: 'Unver' }); [s, j] = await call(un, 'post', { room: 'macro', text: 'hello there friends' }); ok(s === 401, 'unverified e-mail cannot even log in, so cannot post');
  // rules
  [s, j] = await call(a, 'post', { room: 'macro', text: 'This is a guaranteed 100% win, join my VIP channel' }); ok(s === 400 && /promise of profit/.test(j.why), 'profit promise refused');
  [s, j] = await call(a, 'post', { room: 'macro', text: 'dm me for signals https://bit.ly/x' }); ok(s === 400, 'contact bait and short link refused');
  [s, j] = await call(a, 'post', { room: 'macro', stance: 'bullish', text: 'Buy.' }); ok(s === 400 && /Say why/.test(j.why), 'a side without reasons refused');
  [s, j] = await call(a, 'post', { room: 'nope', text: 'hello there' }); ok(s === 400, 'unknown room refused');
  [s, j] = await call(a, 'post', { room: 'ai', stance: 'bullish', sym: 'NVDA', px: 138.11, text: 'Data-centre demand still outruns supply and the 200-day average is holding, so I lean bullish for weeks.', ev: { verdict: 'HOLD', px: 138.11, for: ['58% chance'], against: ['below 200-day', '<b>x</b>'] } });
  ok(s === 200 && j.post.by === 'Alice_1' && j.post.px === 138.11 && j.post.ev.against[1] === 'x' && j.post.mine, 'evidence post stored with price at the time, html stripped | ' + JSON.stringify(j).slice(0, 160));
  const pid = j.post.id;
  [s, j] = await call(b, 'post', { room: 'ai', stance: 'challenge', parent: pid, text: 'Counter-evidence: capex guidance from two big buyers was trimmed last quarter, which cuts demand.' }); ok(s === 200 && j.post.kind === 'challenge', 'challenge reply');
  [s, j] = await call(b, 'post', { room: 'ai', stance: 'challenge', text: 'Counter-evidence without a post to answer, long enough text here.' }); ok(s === 400, 'challenge needs a post');
  [s, j] = await call(c, 'react', { post: pid, k: 'evidence' }); [s, j] = await call(c, 'react', { post: pid, k: 'useful' });
  [s, j] = await call(a, 'react', { post: pid, k: 'useful' }); ok(s === 400, 'no self-reaction');
  [s, j] = await call(c, 'feed', null, '?room=ai'); ok(s === 200 && j.items.length === 2 && j.items[0].e === 1 && j.items[0].u === 1 && !j.items[0].mine && j.items[0].my.length === 2, 'feed shows counts, reply and own reactions');
  ok(!JSON.stringify(j).includes('example.com') && !/"uid"/.test(JSON.stringify(j)), 'feed leaks no e-mail or user id');
  [s, j] = await call(c, 'feed', null, '?room=%24NVDA'); ok(s === 200 && j.items.length === 0, 'symbol room opens empty');
  // limits
  for (let i = 0; i < 4; i++) await call(d, 'post', { room: '$MU', text: 'Micron note number ' + i + ' with enough words' });
  [s, j] = await call(d, 'post', { room: '$MU', text: 'fifth post in the same symbol room' }); ok(s === 429, 'four posts per symbol room per day');
  let last = 0; for (let i = 0; i < 6; i++) { [s] = await call(c, 'post', { room: 'macro', text: 'Macro post ' + i + ' with words' }); last = s; } ok(last === 429, 'five posts per ten minutes');
  // reports and moderation
  [s, j] = await call(b, 'post', { room: 'begin', text: 'What is a stop-loss, in simple words please?', stance: 'question' }); const qid = j.post.id;
  for (const u of [a, c, d]) await call(u, 'report', { post: qid, why: 'spam' });
  [s, j] = await call(a, 'feed', null, '?room=begin'); ok(j.items[0].hidden && j.items[0].text === '', 'three different reporters hide a post');
  [s, j] = await call(a, 'mod', { act: 'queue' }); ok(s === 403, 'only the owner moderates');
  [s, j] = await call(ownU, 'mod', { act: 'queue' }); ok(s === 200 && j.items.length === 1 && j.items[0].reports === 3, 'owner sees the queue');
  [s, j] = await call(ownU, 'mod', { act: 'unhide', post: qid }); [s, j] = await call(a, 'feed', null, '?room=begin'); ok(!j.items[0].hidden, 'owner can restore');
  [s, j] = await call(ownU, 'mod', { act: 'ban', post: pid }); [s, j] = await call(a, 'post', { room: 'macro', text: 'after the ban I write again' }); ok(s === 403, 'banned account cannot post');
  [s, j] = await call(b, 'del', { post: qid }); ok(s === 200, 'author deletes own post'); [s, j] = await call(c, 'del', { post: pid }); ok(s === 403, 'cannot delete someone elses post');
  // account deletion removes posts
  R.purgeUser(require('./accounts').sessionOf(b.d.dev, b.sess).u.id); [s, j] = await call(c, 'feed', null, '?room=ai'); ok(!j.items.some(x => x.by === 'Bob'), 'deleting an account removes its posts');
  ok((fs.statSync(process.env.ROOMS_FILE).mode & 0o077) === 0, 'rooms file is private (600)');
  srv.close(); console.log(`rooms: ${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
})();
