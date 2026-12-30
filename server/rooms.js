'use strict';
// WOLF Intelligence Rooms (owner, 22 Dec 2026): users exchange analysis around EVIDENCE, not hype.
// Rules built into the server (not only the screen):
//  - approved guests can read; posting/reacting/reporting needs an account; the public name is a chosen handle, never the e-mail;
//  - a post that takes a side (bullish / bearish) must say why (>= 40 characters) and may attach an evidence snapshot (price, verdict, for/against lines);
//  - submitted evidence is unverified member content, never represented as server-verified market history or performance;
//  - reactions are "useful" and "has evidence" only; a reply can be a "challenge" (counter-evidence), shown with the post;
//  - promises of profit, "guaranteed", paid-group invites, private-message bait and shortened links are refused;
//  - 5 posts / 10 min and 40 / day per user, 4 posts per symbol room per day; 3 reports from different people hide a post until the owner decides;
//  - the owner (gate role owner) can hide, remove and ban; a user can delete own posts; deleting the account removes the posts.
// Storage: ROOMS_FILE (default /var/lib/wolf/rooms.json), atomic writes, mode 600.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const gate = require('./gate'), accounts = require('./accounts');
const FILE = () => process.env.ROOMS_FILE || '/var/lib/wolf/rooms.json';
const MAXTXT = 1200, MINWHY = 40, KEEP = 3000;
const now = () => Date.now(), rid = () => crypto.randomBytes(6).toString('hex');
const ROOMS = [
  { id: 'macro', name: 'Global macro', desc: 'Rates, inflation, central banks, oil, currencies and what they mean for markets.' },
  { id: 'ai', name: 'AI & chips', desc: 'Semiconductors, AI spending, software. Share evidence for and against.' },
  { id: 'crypto', name: 'Crypto', desc: 'Coins, flows, regulation. No pump groups.' },
  { id: 'earnings', name: 'Earnings', desc: 'Reports before and after: what was expected, what happened.' },
  { id: 'begin', name: 'Beginners', desc: 'Ask anything. Simple questions are welcome.' },
  { id: 'review', name: 'Review: what we got wrong', desc: 'Look back at calls, including the bad ones.' }];
let db = null, dbM = 0;
function load() { try { const m = fs.statSync(FILE()).mtimeMs; if (db && m === dbM) return db; db = JSON.parse(fs.readFileSync(FILE(), 'utf8')); dbM = m; } catch (e) { if (!db) db = {}; } db.posts = db.posts || []; db.handles = db.handles || {}; db.bans = db.bans || {}; db.reports = db.reports || []; return db; }
function save() { fs.mkdirSync(path.dirname(FILE()), { recursive: true }); const t = FILE() + '.tmp' + process.pid; fs.writeFileSync(t, JSON.stringify(db), { mode: 0o600 }); fs.renameSync(t, FILE()); try { dbM = fs.statSync(FILE()).mtimeMs; } catch (e) { } }
const symRoom = id => /^\$[A-Z0-9.\-^]{1,10}$/.test(id);
const roomOk = id => ROOMS.some(r => r.id === id) || symRoom(id);
// refused content: profit promises, guaranteed wins, paid/private group bait, shortened or raw-IP links, contact bait
const BAD = [/guarantee[ds]?\b/i, /risk[- ]?free/i, /sure (profit|win|thing)/i, /100\s?% (win|profit|safe)/i, /double your (money|account)/i, /\b(dm|pm) me\b/i, /whats?app|telegram|t\.me\/|discord\.gg/i, /join (my|our) (group|channel|vip)/i, /\bsignals? (group|channel)\b/i, /\b(bit\.ly|tinyurl|t\.co|goo\.gl|cutt\.ly)\b/i, /https?:\/\/\d+\.\d+\.\d+\.\d+/i];
function problem(text) { for (const r of BAD) if (r.test(text)) return 'This looks like a promise of profit, a paid group or a contact request. Rooms are for evidence: say what you see and why.'; return ''; }
const brake = new Map();
function braked(uid) { const t = now(), a = (brake.get(uid) || []).filter(x => t - x < 864e5); brake.set(uid, a); if (brake.size > 20000) brake.clear(); return { n10: a.filter(x => t - x < 600e3).length, nd: a.length, push: () => a.push(t) }; }
function who(req) {
  const a = req.headers.authorization || '', tokn = a.startsWith('Bearer ') ? a.slice(7).trim() : '', dev = gate.deviceByToken(tokn);
  if (!dev || dev.off) return null; const ss = accounts.sessionOf(dev, String(req.headers['x-wolf-session'] || '')); if (!ss) return { dev, nouser: true, uid: '', owner: dev.role === 'owner' };
  return { dev, uid: ss.u.id, owner: dev.role === 'owner', verified: !!ss.u.verified };
}
const pubPost = (p, me) => ({ id: p.id, room: p.room, at: p.at, by: db.handles[p.uid] || 'member', mine: !!me && p.uid === me.uid, text: p.hid ? '' : p.text, hidden: !!p.hid, stance: p.stance || '', sym: p.sym || '', px: null, ev: null, memberEvidence: !p.hid && (p.px || p.ev) ? { source: 'member_unverified', px: p.px || null, ev: p.ev || null } : null, parent: p.parent || '', kind: p.kind || '', u: (p.rx && p.rx.useful || []).length, e: (p.rx && p.rx.evidence || []).length, my: me ? ['useful', 'evidence'].filter(k => (p.rx && p.rx[k] || []).includes(me.uid)) : [] });
function handleOf(uid) { load(); return db.handles[uid] || ''; }
function setHandle(me, name) {
  name = String(name || '').trim(); if (!/^[A-Za-z][A-Za-z0-9_]{2,19}$/.test(name)) return [400, { ok: false, why: 'Use 3 to 20 letters, digits or _ (start with a letter).' }];
  if (/wolf|admin|owner|support|moderator/i.test(name) && !me.owner) return [400, { ok: false, why: 'This name is reserved.' }];
  load(); if (Object.entries(db.handles).some(([u, h]) => h.toLowerCase() === name.toLowerCase() && u !== me.uid)) return [409, { ok: false, why: 'This name is taken.' }];
  db.handles[me.uid] = name; save(); return [200, { ok: true, handle: name }];
}
function post(me, b) {
  load(); if (db.bans[me.uid]) return [403, { ok: false, why: 'Posting is switched off for this account.' }];
  if (!db.handles[me.uid]) return [400, { ok: false, why: 'Choose a public name first.', need: 'handle' }];
  if (!me.verified) return [403, { ok: false, why: 'Verify your e-mail first.', need: 'verify' }];
  const room = String(b.room || ''); if (!roomOk(room)) return [400, { ok: false, why: 'Unknown room.' }];
  const text = String(b.text || '').trim().replace(/\s{3,}/g, '  '); if (text.length < 3) return [400, { ok: false, why: 'Write something.' }]; if (text.length > MAXTXT) return [400, { ok: false, why: 'Too long (max ' + MAXTXT + ').' }];
  const bad = problem(text); if (bad) return [400, { ok: false, why: bad }];
  const stance = ['bullish', 'bearish', 'question', 'info', 'challenge'].includes(b.stance) ? b.stance : 'info';
  if ((stance === 'bullish' || stance === 'bearish' || stance === 'challenge') && text.length < MINWHY) return [400, { ok: false, why: 'Say why: at least ' + MINWHY + ' characters of reasons for a bullish, bearish or challenge post.' }];
  let parent = ''; if (b.parent) { const pp = db.posts.find(x => x.id === b.parent); if (!pp || pp.parent || pp.room !== room) return [400, { ok: false, why: 'Cannot reply to that.' }]; parent = pp.id; }
  if (stance === 'challenge' && !parent) return [400, { ok: false, why: 'A challenge answers a post.' }];
  const br = braked(me.uid); if (br.n10 >= 5 || br.nd >= 40) return [429, { ok: false, why: 'Slow down: too many posts. Try again later.' }];
  if (symRoom(room) && db.posts.filter(x => x.uid === me.uid && x.room === room && now() - x.at < 864e5).length >= 4) return [429, { ok: false, why: 'Four posts per symbol per day is the limit.' }];
  const sym = symRoom(room) ? room.slice(1) : /^[A-Z0-9.\-^]{1,10}$/.test(String(b.sym || '')) ? String(b.sym) : '';
  const px = sym && +b.px > 0 && +b.px < 1e7 ? +(+b.px).toPrecision(8) : null;
  let ev = null; if (b.ev && typeof b.ev === 'object') { const L = a => Array.isArray(a) ? a.slice(0, 6).map(x => String(x).replace(/<[^>]*>/g, '').slice(0, 160)) : []; ev = { verdict: String(b.ev.verdict || '').slice(0, 20), at: +b.ev.at || now(), px: +b.ev.px > 0 ? +b.ev.px : null, for: L(b.ev.for), against: L(b.ev.against) }; if (problem(JSON.stringify(ev))) ev = null; }
  const p = { id: rid(), uid: me.uid, room, at: now(), text, stance, sym, px, ev, parent, rx: {}, kind: parent ? (stance === 'challenge' ? 'challenge' : 'reply') : '' };
  db.posts.push(p); if (db.posts.length > KEEP) db.posts = db.posts.slice(-KEEP); br.push(); save(); return [200, { ok: true, post: pubPost(p, me) }];
}
function feed(me, q) {
  load(); const room = String(q.get('room') || ''); if (!roomOk(room)) return [400, { ok: false, why: 'Unknown room.' }];
  const since = +q.get('since') || 0, all = db.posts.filter(p => p.room === room && p.at > since && !(db.bans[p.uid] && !me.owner)).slice(-200);
  return [200, { ok: true, guest: !!me.nouser, handle: db.handles[me.uid] || '', items: all.map(p => pubPost(p, me)) }];
}
function list(me) { load(); const t = now(); return [200, { ok: true, guest: !!me.nouser, owner: !!me.owner, todo: me.owner ? db.posts.filter(x => !x.dec && (x.hid || db.reports.some(r => r.post === x.id))).length : 0, handle: db.handles[me.uid] || '', rooms: ROOMS.map(r => { const ps = db.posts.filter(p => p.room === r.id && !p.hid); return Object.assign({}, r, { n: ps.length, n7: ps.filter(p => t - p.at < 7 * 864e5).length, last: ps.length ? ps[ps.length - 1].at : 0 }) }), hot: [...new Set(db.posts.filter(p => symRoom(p.room) && !p.hid && t - p.at < 3 * 864e5).map(p => p.room))].slice(-8) }]; }
function react(me, b) { load(); const p = db.posts.find(x => x.id === b.post); if (!p || p.uid === me.uid || !['useful', 'evidence'].includes(b.k)) return [400, { ok: false }]; p.rx = p.rx || {}; const a = p.rx[b.k] = p.rx[b.k] || []; const i = a.indexOf(me.uid); if (i >= 0) a.splice(i, 1); else a.push(me.uid); save(); return [200, { ok: true }]; }
function report(me, b) { load(); const p = db.posts.find(x => x.id === b.post); if (!p || p.uid === me.uid) return [400, { ok: false }]; if (db.reports.some(r => r.post === p.id && r.by === me.uid)) return [200, { ok: true }]; db.reports.push({ post: p.id, by: me.uid, why: String(b.why || '').slice(0, 120), at: now() }); if (new Set(db.reports.filter(r => r.post === p.id).map(r => r.by)).size >= 3) p.hid = 1; save(); return [200, { ok: true }]; }
function del(me, b) { load(); const i = db.posts.findIndex(x => x.id === b.post); if (i < 0) return [404, { ok: false }]; const p = db.posts[i]; if (p.uid !== me.uid && !me.owner) return [403, { ok: false }]; db.posts = db.posts.filter(x => x.id !== p.id && x.parent !== p.id); save(); return [200, { ok: true }]; }
// owner only: what people reported and nobody has decided yet, what is hidden, who is switched off
function mod(me, b) {
  if (!me.owner) return [403, { ok: false }]; load(); const p = db.posts.find(x => x.id === b.post);
  if (b.act === 'queue') {
    const row = x => { const rs = db.reports.filter(r => r.post === x.id); return Object.assign(pubPost(x, me), { text: x.text, memberEvidence: (x.px || x.ev) ? { source: 'member_unverified', px: x.px || null, ev: x.ev || null } : null, reports: rs.length, why: [...new Set(rs.map(r => r.why).filter(Boolean))].slice(0, 5), off: !!db.bans[x.uid] }); };
    return [200, { ok: true, items: db.posts.filter(x => !x.dec && (x.hid || db.reports.some(r => r.post === x.id))).slice(-50).map(row),
      hidden: db.posts.filter(x => x.hid && x.dec).slice(-50).map(row), bans: Object.keys(db.bans).map(u => ({ by: db.handles[u] || 'member', at: db.bans[u] })) }];
  }
  if (b.act === 'unban') { const n = String(b.name || ''), k = Object.keys(db.bans).find(u => (db.handles[u] || 'member') === n); if (!k) return [404, { ok: false }]; delete db.bans[k]; save(); return [200, { ok: true }]; }
  if (!p) return [400, { ok: false }];
  if (b.act === 'hide') { p.hid = 1; p.dec = now(); }
  else if (b.act === 'unhide') { delete p.hid; delete p.dec; db.reports = db.reports.filter(r => r.post !== p.id); }
  else if (b.act === 'ban') { if (p.uid === me.uid) return [400, { ok: false, why: 'That is your own post.' }]; db.bans[p.uid] = now(); p.hid = 1; p.dec = now(); }
  else return [400, { ok: false }];
  save(); return [200, { ok: true }];
}
function purgeUser(uid) {
  load(); const removed = new Set(db.posts.filter(p => p.uid === uid).map(p => p.id));
  db.posts = db.posts.filter(p => p.uid !== uid);
  for (const p of db.posts) if (p.rx) for (const k of ['useful', 'evidence']) if (Array.isArray(p.rx[k])) p.rx[k] = p.rx[k].filter(u => u !== uid);
  delete db.handles[uid]; delete db.bans[uid];
  db.reports = db.reports.filter(r => r.by !== uid && !removed.has(r.post)); save();
}
function handle(req, res, u) {
  res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); const send = ([c, j]) => { res.statusCode = c; res.end(JSON.stringify(j)); };
  const me = who(req); if (!me) { send([401, { ok: false, why: 'no access' }]); return true; }
  const op = u.pathname.slice(7);
  // an approved phone may READ without an account; writing needs one. The owner's phone may also moderate without logging in.
  if (me.nouser && req.method !== 'GET' && !(me.owner && (op === 'mod' || op === 'del'))) { req.resume(); send([401, { ok: false, why: 'please log in' }]); return true; }
  if (req.method === 'GET') { send(op === 'list' ? list(me) : op === 'feed' ? feed(me, u.searchParams) : [404, { ok: false }]); return true; }
  if (req.method !== 'POST') { send([405, { ok: false }]); return true; }
  let s = ''; req.on('data', c => { s += c; if (s.length > 12000) req.destroy(); }); req.on('error', () => { }); req.on('end', () => { let b = {}; try { b = JSON.parse(s || '{}'); } catch (e) { }
    try { send(op === 'post' ? post(me, b) : op === 'react' ? react(me, b) : op === 'report' ? report(me, b) : op === 'del' ? del(me, b) : op === 'handle' ? setHandle(me, b.name) : op === 'mod' ? mod(me, b) : [404, { ok: false }]); } catch (e) { send([500, { ok: false, why: 'server error' }]); } });
  return true;
}
module.exports = { handle, ROOMS, problem, purgeUser, handleOf, _pub: pubPost };
