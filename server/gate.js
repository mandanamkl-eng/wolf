'use strict';
// WOLF device gate (owner, 17 Dec 2026): "only phones I give access to may use WOLF; I can take access back any time;
// nobody else (not even me by mistake) can pass it on without my OK".
//
// How it works
// - Every phone needs its own access code once. A code works on ONE phone only and is used up at the first use.
//   The phone then gets a long random device key (kept on that phone). The server stores only a SHA-256 hash of it.
// - The owner's phone joins with an owner code printed by the installer (`sudo wolf-owner-code` prints a new one).
// - Only the owner's phone can make new codes, see all phones and take access away (or give it back).
// - A shared link alone does nothing: without a device key the app shows only the lock screen.
// Storage: one JSON file (GATE_FILE, default /var/lib/wolf/gate.json), written atomically. Reloaded when it changes on disk.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FILE = process.env.GATE_FILE || '/var/lib/wolf/gate.json';
const CODE_DAYS = +(process.env.GATE_CODE_DAYS || 7);
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no 0/O, 1/I/L
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const now = () => Date.now();
const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

let db = null, dbM = 0;
function load() {
  try {
    const m = fs.statSync(FILE).mtimeMs;
    if (db && m === dbM) return db;
    db = JSON.parse(fs.readFileSync(FILE, 'utf8')); dbM = m;
  } catch (e) { if (!db) db = {}; }
  db.devices = db.devices || []; db.invites = db.invites || [];
  return db;
}
function save() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + '.tmp' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, FILE);
  try { dbM = fs.statSync(FILE).mtimeMs; } catch (e) { }
}
function newCode() {
  let s = ''; const b = crypto.randomBytes(10);
  for (let i = 0; i < 10; i++) s += ABC[b[i] % ABC.length];
  return s.slice(0, 5) + '-' + s.slice(5);           // e.g. K7QMX-2RPWA (about 49 bits, single use, expires)
}
const id = () => crypto.randomBytes(6).toString('hex');

// make an access code. role 'owner' only from the server's own command line (installer / wolf-owner-code).
function makeInvite(name, role = 'user', opts = {}) {
  load();
  // 21 Dec 2026 (owner): a PERMANENT code for a person (e.g. the spouse): no expiry, not used up, works on several of that person's
  // phones/browsers (max 5 at a time: a 6th join locks the oldest). Long (12 letters), stored only as a hash, revocable any time
  // (revoking also locks every phone that joined with it). One-time codes stay as they were.
  if (opts.perm) {
    const raw = crypto.randomBytes(12); let c = ''; for (let i = 0; i < 12; i++) c += ABC[raw[i] % ABC.length];
    const code = c.slice(0, 6) + '-' + c.slice(6);   // 12 letters (about 59 bits), 13 characters: fits the old 14-character code box too
    db.invites.push({ id: id(), h: sha(normCode(code)), name: String(name || 'Person').slice(0, 40), role, made: now(), exp: 0, used: 0, perm: 1, max: Math.max(1, Math.min(10, +opts.max || 5)) });
    save();
    return { code, perm: true };
  }
  const code = newCode();
  db.invites.push({ id: id(), h: sha(normCode(code)), name: String(name || 'Phone').slice(0, 40), role, made: now(), exp: now() + CODE_DAYS * 864e5, used: 0 });
  db.invites = db.invites.filter(v => v.perm || !v.used || now() - v.used < 30 * 864e5).slice(-200);
  save();
  return { code, exp: now() + CODE_DAYS * 864e5 };
}
function hasOwner() { load(); return db.devices.some(d => d.role === 'owner' && !d.off); }

function deviceByToken(tok) {
  if (!tok || String(tok).length < 20) return null;
  load(); const h = sha(tok);
  return db.devices.find(d => d.th === h) || null;
}

// small per-IP brake for code guessing, plus one brake for everybody together (security review 15, 19 Dec 2026):
// an attacker who changes address for every guess is stopped by the total: at most 1000 wrong codes an hour, all addresses together
// (a code has about 49 bits, so even the full 1000 an hour would need billions of years).
const tries = new Map();
let allTries = [];
const ALL_MAX = +(process.env.GATE_JOIN_MAX_HOUR || 1000);
function braked(ip) {
  const t = now(), a = (tries.get(ip) || []).filter(x => t - x < 15 * 60000);
  tries.set(ip, a);
  if (tries.size > 5000) tries.clear();
  allTries = allTries.filter(x => t - x < 3600000);
  return a.length >= 10 || allTries.length >= ALL_MAX;
}
function noteTry(ip) { (tries.get(ip) || tries.set(ip, []).get(ip)).push(now()); allTries.push(now()); }

// one-time tickets for the live price socket (security review 16): a browser cannot send a header when it opens a WebSocket,
// so the app used to put the long device key in the address (?k=...), where proxies and logs can keep it. Now the app asks for a
// ticket first (device key in the header, as everywhere else) and opens the socket with the ticket: it works once, for 60 seconds.
const tickets = new Map();   // ticket -> { id, exp }
function makeTicket(dev) {
  const t = now();
  for (const [k, v] of tickets) if (v.exp < t) tickets.delete(k);
  if (tickets.size > 20000) tickets.clear();
  const tk = crypto.randomBytes(24).toString('base64url');
  tickets.set(tk, { id: dev.id, exp: t + 60000 });
  return tk;
}
// returns the device id the ticket belongs to (and uses the ticket up), or '' when it is unknown, old or the phone lost access
function useTicket(tk) {
  const v = tickets.get(String(tk || '')); if (!v) return '';
  tickets.delete(String(tk));
  return v.exp >= now() && activeId(v.id) ? v.id : '';
}
function activeId(devId) { load(); return !!devId && db.devices.some(d => d.id === devId && !d.off); }
// ids of every phone that has access right now (for the alert sender, so a phone whose access was taken back gets no alerts)
function listDevices() { load(); return db.devices.map(d => ({ id: d.id, name: d.name })); }
function activeIds() { load(); return db.devices.filter(d => !d.off).map(d => d.id); }

function join(code, ua, ip) {
  if (braked(ip)) return [429, { ok: false, why: 'too many tries, wait 15 minutes' }];
  load();
  const h = sha(normCode(code));
  const inv = db.invites.find(v => v.h === h);
  if (!inv || (!inv.perm && inv.used) || inv.off || (!inv.perm && inv.exp < now())) { noteTry(ip); return [403, { ok: false, why: inv && !inv.perm && inv.used ? 'code already used' : inv && (inv.off || (!inv.perm && inv.exp < now())) ? 'code expired' : 'wrong code' }]; }
  const tok = crypto.randomBytes(32).toString('base64url');
  const d = { id: id(), th: sha(tok), name: inv.name, role: inv.role === 'owner' ? 'owner' : 'user', made: now(), seen: now(), ua: String(ua || '').slice(0, 160), off: 0 };
  if (inv.perm) {
    d.inv = inv.id; inv.last = now();
    const mine = db.devices.filter(x => x.inv === inv.id && !x.off).sort((p, q) => (p.seen || 0) - (q.seen || 0));
    while (mine.length >= (inv.max || 5)) { mine.shift().off = now(); }   // the least recently used phone makes room
  } else { inv.used = now(); inv.dev = d.id; }
  db.devices.push(d); save();
  return [200, { ok: true, token: tok, role: d.role, name: d.name, id: d.id }];
}

function me(dev, ua) {
  if (!dev) return [401, { ok: false, why: 'no access' }];
  if (dev.off) return [401, { ok: false, why: 'access taken back' }];
  if (now() - (dev.seen || 0) > 10 * 60000) { dev.seen = now(); if (ua) dev.ua = String(ua).slice(0, 160); save(); }
  return [200, { ok: true, role: dev.role, name: dev.name, id: dev.id }];
}

function ownerApi(dev, op, b) {
  if (!dev || dev.off || dev.role !== 'owner') return [403, { ok: false, why: 'owner only' }];
  load();
  if (op === 'list') return [200, { ok: true, me: dev.id,
    devices: db.devices.map(d => ({ id: d.id, name: d.name, role: d.role, made: d.made, seen: d.seen, ua: d.ua, off: d.off || 0 })),
    invites: db.invites.filter(v => v.perm ? !v.off : (!v.used && !v.off && v.exp > now())).map(v => ({ id: v.id, name: v.name, made: v.made, exp: v.exp, perm: !!v.perm, devices: v.perm ? db.devices.filter(x => x.inv === v.id && !x.off).length : undefined })) }];
  if (op === 'invite') { const r = makeInvite(b.name, 'user', { perm: !!b.perm }); return [200, { ok: true, ...r }]; }   // role 'owner' only from the server's command line
  const d = db.devices.find(x => x.id === b.id);
  if (op === 'revoke') {
    if (!d) return [404, { ok: false, why: 'not found' }];
    if (d.id === dev.id) return [400, { ok: false, why: 'you cannot lock your own phone' }];
    d.off = now(); save(); return [200, { ok: true }];
  }
  if (op === 'allow') { if (!d) return [404, { ok: false, why: 'not found' }]; d.off = 0; save(); return [200, { ok: true }]; }
  if (op === 'rename') { if (!d) return [404, { ok: false, why: 'not found' }]; d.name = String(b.name || d.name).slice(0, 40); save(); return [200, { ok: true }]; }
  if (op === 'cancel') { const v = db.invites.find(x => x.id === b.id); if (!v) return [404, { ok: false, why: 'not found' }]; v.off = now(); if (v.perm) db.devices.forEach(x => { if (x.inv === v.id && x.id !== dev.id) x.off = x.off || now(); }); save(); return [200, { ok: true }]; }
  if (op === 'forget') {
    if (!d || d.id === dev.id) return [400, { ok: false, why: 'not possible' }];
    db.devices = db.devices.filter(x => x !== d); save(); return [200, { ok: true }];
  }
  return [404, { ok: false, why: 'unknown' }];
}

const bearer = req => { const a = req.headers.authorization || ''; return a.startsWith('Bearer ') ? a.slice(7).trim() : ''; };
// The address of the caller. The server sits behind Caddy on the same machine; Caddy puts the real address LAST in
// X-Forwarded-For. Anything before it was typed by the caller and cannot be trusted (security review 15).
const ipOf = req => { const a = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean); return a.length ? a[a.length - 1] : String(req.socket.remoteAddress || ''); };

function readBody(req) {
  return new Promise(res => {
    let s = ''; req.on('data', c => { s += c; if (s.length > 4096) req.destroy(); });
    req.on('end', () => { try { res(JSON.parse(s || '{}')); } catch (e) { res({}); } });
    req.on('error', () => res({}));
  });
}

// handles /gate/* ; returns true if it answered
function handle(req, res, u) {
  if (!u.pathname.startsWith('/gate/')) return false;
  res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
  const send = ([c, j]) => { res.statusCode = c; res.end(JSON.stringify(j)); };
  const op = u.pathname.slice(6);
  const ua = req.headers['user-agent'];
  if (op === 'me' && req.method === 'GET') { send(me(deviceByToken(bearer(req)), ua)); return true; }
  if (req.method !== 'POST') { send([405, { ok: false }]); return true; }
  readBody(req).then(b => {
    try {
      if (op === 'join') return send(join(b.code, ua, ipOf(req)));
      if (op === 'ticket') { const d = deviceByToken(bearer(req)); return send(d && !d.off ? [200, { ok: true, ticket: makeTicket(d), ttl: 60 }] : [401, { ok: false, why: 'no access' }]); }
      return send(ownerApi(deviceByToken(bearer(req)), op, b));
    } catch (e) { send([500, { ok: false, why: 'server error' }]); }
  });
  return true;
}
// is this device key allowed (for /px and /ws)?
function allowed(tok) { const d = deviceByToken(tok); return !!(d && !d.off); }

module.exports = { listDevices, handle, allowed, makeInvite, hasOwner, join, me, ownerApi, deviceByToken, normCode, ipOf, makeTicket, useTicket, activeId, activeIds,
  _reset: () => { db = null; dbM = 0; tries.clear(); allTries = []; tickets.clear(); } };

// command line (run on the server as the wolf user):  node gate.js owner-code   -> prints a one-time owner code
if (require.main === module) {
  const cmd = process.argv[2];
  if (cmd === 'owner-code') {
    const r = makeInvite('Owner phone', 'owner');
    console.log('\n  WOLF OWNER CODE:  ' + r.code + '\n  (works once, on one phone, for ' + CODE_DAYS + ' days)\n');
  } else if (cmd === 'perm-code') {   // node gate.js perm-code "Name" [owner]  -> a permanent code for a person (spouse) or for the owner herself
    const role = process.argv[4] === 'owner' ? 'owner' : 'user', r = makeInvite(process.argv[3] || (role === 'owner' ? 'Owner' : 'Family'), role, { perm: true });
    console.log('\n  PERMANENT WOLF CODE (' + role + ', ' + (process.argv[3] || '') + '):  ' + r.code + '\n  Works on up to 5 phones/browsers, never expires. Keep it private (password manager). Revoke it in the app: Settings > Phones & access.\n');
  } else if (cmd === 'status') {
    load(); console.log(JSON.stringify({ owner: hasOwner(), devices: db.devices.map(d => ({ name: d.name, role: d.role, off: !!d.off, seen: new Date(d.seen).toISOString() })) }, null, 1));
  } else console.log('usage: node gate.js owner-code | perm-code "Name" [owner] | status');
}
