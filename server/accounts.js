'use strict';
// WOLF accounts (owner, 21 Dec 2026): real sign-up, e-mail verification, login, password reset, logout, session list + revoke,
// export / delete, and one private data blob per user. It sits ON TOP of the device gate (gate.js), it does not replace it:
//   - every /acct/* call needs an approved phone (device key in Authorization: Bearer), so nobody can register from outside;
//   - a session belongs to ONE phone: the session token (header X-Wolf-Session) only works together with that phone's device key;
//   - one user can never read or write another user's data (the blob path comes from the session, never from the request).
// Stored: e-mail, scrypt password hash (random salt), SHA-256 of tokens (never the tokens), sessions. File ACCT_FILE (mode 600).
// No secrets in this file. Mail needs the owner's SMTP provider, see mailer.js.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const gate = require('./gate'), mailer = require('./mailer');

const FILE = () => process.env.ACCT_FILE || '/var/lib/wolf/accounts.json';
const DATA_DIR = () => process.env.ACCT_DATA || path.join(path.dirname(FILE()), 'acct-data');
const APP_URL = () => process.env.APP_URL || 'https://mandanamkl-eng.github.io/wolf/trade/';
const VERIFY_H = 24, RESET_H = 1, SESS_DAYS = 30, IDLE_DAYS = 14, BLOB_MAX = 200 * 1024, MAX_SESS = 20;
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const now = () => Date.now();
const rid = () => crypto.randomBytes(8).toString('hex');
const tok = () => crypto.randomBytes(32).toString('base64url');

let db = null, dbM = 0;
function load() {
  try { const m = fs.statSync(FILE()).mtimeMs; if (db && m === dbM) return db; db = JSON.parse(fs.readFileSync(FILE(), 'utf8')); dbM = m; } catch (e) { if (!db) db = {}; }
  db.users = db.users || []; db.sessions = db.sessions || [];
  return db;
}
function save() {
  fs.mkdirSync(path.dirname(FILE()), { recursive: true });
  const tmp = FILE() + '.tmp' + process.pid; fs.writeFileSync(tmp, JSON.stringify(db), { mode: 0o600 }); fs.renameSync(tmp, FILE());
  try { dbM = fs.statSync(FILE()).mtimeMs; } catch (e) { }
}

// ---- passwords: scrypt, 16 bytes salt. Policy: 10-200 characters, not the e-mail, not a very common one.
const scrypt = (pw, salt) => new Promise((res, rej) => crypto.scrypt(String(pw), salt, 32, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => e ? rej(e) : res(k)));
async function hashPw(pw) { const salt = crypto.randomBytes(16); return 's1$' + salt.toString('base64') + '$' + (await scrypt(pw, salt)).toString('base64'); }
async function checkPw(pw, stored) {
  const p = String(stored || '').split('$'); if (p[0] !== 's1' || p.length !== 3) return false;
  const k = await scrypt(pw, Buffer.from(p[1], 'base64')), want = Buffer.from(p[2], 'base64');
  return k.length === want.length && crypto.timingSafeEqual(k, want);
}
const COMMON = new Set(['password12', 'password123', '1234567890', 'qwertyuiop', 'iloveyou12', 'wolftrade12', 'wolf123456', 'letmein1234']);
function pwProblem(pw, email) {
  pw = String(pw || '');
  if (pw.length < 10) return 'password must have at least 10 characters';
  if (pw.length > 200) return 'password is too long';
  if (COMMON.has(pw.toLowerCase()) || /^(.)\1+$/.test(pw)) return 'password is too easy to guess';
  if (email && pw.toLowerCase() === String(email).toLowerCase()) return 'password must not be your e-mail';
  return '';
}
const normEmail = e => String(e || '').trim().toLowerCase();
const okEmail = e => e.length <= 254 && /^[^\s@<>"',;:\\]+@[^\s@<>"',;:\\]+\.[^\s@<>"',;:\\]{2,}$/.test(e);
let DUMMY = null;   // so an unknown e-mail costs the same time as a known one

// ---- brakes: per address and per e-mail (a wrong password 5 times locks that e-mail for 15 minutes)
const ipTries = new Map(), mailTries = new Map();
function brakeCount(m, k, win) { const t = now(), a = (m.get(k) || []).filter(x => t - x < win); m.set(k, a); if (m.size > 20000) m.clear(); return a.length; }
const note = (m, k) => (m.get(k) || m.set(k, []).get(k)).push(now());
const ipBraked = ip => brakeCount(ipTries, ip, 15 * 60000) >= 30;

function sessionOf(dev, sTok) {
  if (!dev || dev.off || !sTok) return null;
  load(); const h = sha(sTok), t = now();
  const s = db.sessions.find(x => x.th === h);
  if (!s || s.dev !== dev.id || s.exp < t || t - s.seen > IDLE_DAYS * 864e5) return null;
  const u = db.users.find(x => x.id === s.uid); if (!u) return null;
  if (t - s.seen > 10 * 60000) { s.seen = t; save(); }
  return { s, u };
}
function purge() { const t = now(); load(); const n = db.sessions.length; db.sessions = db.sessions.filter(s => s.exp > t && t - s.seen < IDLE_DAYS * 864e5); if (db.sessions.length !== n) save(); }
function newSession(u, dev, ua) {
  load(); purge(); const t = tok();
  db.sessions.push({ id: rid(), th: sha(t), uid: u.id, dev: dev.id, made: now(), seen: now(), exp: now() + SESS_DAYS * 864e5, ua: String(ua || '').slice(0, 120) });
  const mine = db.sessions.filter(s => s.uid === u.id); if (mine.length > MAX_SESS) { const drop = new Set(mine.slice(0, mine.length - MAX_SESS).map(s => s.id)); db.sessions = db.sessions.filter(s => !drop.has(s.id)); }
  save(); return t;
}
// audit trail (append-only, no secrets): what happened, to which user id, from which address (hashed). The owner can delete old lines at any time.
function audit(ev, uid, ip) { try { fs.mkdirSync(path.dirname(FILE()), { recursive: true }); fs.appendFileSync(path.join(path.dirname(FILE()), 'accounts-audit.log'), JSON.stringify({ t: new Date().toISOString(), ev, u: uid || '', ip: ip ? sha(ip).slice(0, 8) : '' }) + '\n', { mode: 0o600 }); } catch (e) { } }
const mailTo = new Map();   // at most 3 mails an hour to one address (nobody can use WOLF to flood an inbox); the answer to the caller stays the same
function mailBraked(email) { const n = brakeCount(mailTo, email, 3600000); if (n >= 3) return true; note(mailTo, email); return false; }
const pub = u => ({ email: u.email, verified: !!u.verified, made: u.made });

async function mail(to, subject, text) { try { return await mailer.send(to, subject, text); } catch (e) { return 'failed'; } }
function link(kind, t) { return APP_URL() + '#' + kind + '=' + t; }

async function startVerify(u) {
  const t = tok(); u.vtok = { h: sha(t), exp: now() + VERIFY_H * 36e5 };
  return mail(u.email, 'Confirm your WOLF e-mail', 'Open this link on the phone where you use WOLF to confirm your e-mail (valid ' + VERIFY_H + ' hours):\n\n' + link('verify', t) + '\n\nIf you did not ask for this, ignore this mail. Nothing happens without the link.');
}

// ---- operations. Each returns [httpStatus, json]. dev = approved phone (checked by the caller), sTok = session token.
async function signup(dev, b, ip) {
  if (ipBraked(ip)) return [429, { ok: false, why: 'too many tries, wait 15 minutes' }]; note(ipTries, ip);
  const email = normEmail(b.email); if (!okEmail(email)) return [400, { ok: false, why: 'e-mail does not look right' }];
  const bad = pwProblem(b.password, email); if (bad) return [400, { ok: false, why: bad }];
  const ph = await hashPw(b.password);               // always done, so an existing address costs the same time as a new one
  load(); let u = db.users.find(x => x.email === email), delivery = 'smtp';
  if (mailBraked(email)) return [200, { ok: true, check: 'mail', delivery: mailer.mode() === 'smtp' ? 'smtp' : 'outbox' }];
  if (u && u.verified) {   // same answer as a new sign-up: nobody can learn which e-mails exist. The owner of the address is told.
    delivery = await mail(email, 'Your WOLF account', 'Someone used this e-mail to sign up for WOLF, but it already has an account. If it was you, log in or use "Forgot password". If not, ignore this mail.');
  } else {
    if (!u) { u = { id: rid(), email, made: now(), verified: 0 }; db.users.push(u); }
    u.ph = ph;            // an unverified claim is replaced by the newest sign-up
    u.dev = dev.id;
    // While no mail provider is set up, the owner's own approved phone needs no confirm link. Everyone else waits for the link or for the owner (pending/confirm).
    if (dev.role === 'owner' && mailer.mode() !== 'smtp') { u.verified = now(); u.by = 'owner'; delete u.vtok; save(); audit('signup-owner', u.id, ip); return [200, { ok: true, ready: true }]; }
    delivery = await startVerify(u); save(); audit('signup', u.id, ip);
  }
  return [200, { ok: true, check: 'mail', delivery }];
}
async function verify(b, ip) {
  if (ipBraked(ip)) return [429, { ok: false, why: 'too many tries, wait 15 minutes' }]; note(ipTries, ip);
  // The person who opens the link must also type the password they chose. Someone who signed up with another person's e-mail
  // (to take the name before them) does not know that person's choice, and the real owner does not know the stranger's password: no takeover.
  load(); const h = sha(b.token || ''), u = db.users.find(x => x.vtok && x.vtok.h === h);
  if (!u || u.vtok.exp < now()) return [400, { ok: false, why: 'link is wrong or too old' }];
  const uid = u.id, priorHash = u.ph;
  if (!(await checkPw(b.password, priorHash))) { note(ipTries, ip); return [403, { ok: false, why: 'wrong password. Use the password you chose when you signed up. If it was not you, sign up again with your own password.', needPassword: true }]; }
  // Password verification yields to other requests. Re-check the token and password hash immediately before the synchronous write.
  load(); const current = db.users.find(x => x.id === uid);
  if (!current || !current.vtok || current.vtok.h !== h || current.vtok.exp < now() || current.ph !== priorHash) return [400, { ok: false, why: 'link is wrong or too old' }];
  current.verified = now(); delete current.vtok; save(); audit('verify', uid, ip); return [200, { ok: true }];
}
async function login(dev, b, ip, ua) {
  if (ipBraked(ip)) return [429, { ok: false, why: 'too many tries, wait 15 minutes' }];
  const email = normEmail(b.email); load();
  if (brakeCount(mailTries, email, 15 * 60000) >= 5) return [429, { ok: false, why: 'too many wrong passwords, wait 15 minutes' }];
  const u = db.users.find(x => x.email === email), priorHash = u && u.ph, uid = u && u.id;
  if (!DUMMY) DUMMY = await hashPw('dummy-password-for-timing');
  const good = await checkPw(b.password, priorHash || DUMMY) && !!u;
  if (!good) { note(ipTries, ip); note(mailTries, email); audit('login-fail', u && u.id, ip); return [401, { ok: false, why: 'wrong e-mail or password' }]; }
  // A reset/deletion may race the password check: never issue a new session authenticated with an obsolete password.
  load(); const current = db.users.find(x => x.id === uid);
  if (!current || current.ph !== priorHash) return [401, { ok: false, why: 'wrong e-mail or password' }];
  if (!current.verified) return [403, { ok: false, why: 'confirm your e-mail first (open the link we sent)', unverified: true }];
  mailTries.delete(email); audit('login', uid, ip);
  return [200, { ok: true, session: newSession(current, dev, ua), user: pub(current) }];
}
async function forgot(b, ip) {
  if (ipBraked(ip)) return [429, { ok: false, why: 'too many tries, wait 15 minutes' }]; note(ipTries, ip);
  const email = normEmail(b.email); load(); const u = db.users.find(x => x.email === email); let delivery = 'outbox';
  if (u && !mailBraked(email)) { audit('forgot', u.id, ip); const t = tok(); u.rtok = { h: sha(t), exp: now() + RESET_H * 36e5 }; save();
    delivery = await mail(email, 'Reset your WOLF password', 'Open this link to choose a new password (valid ' + RESET_H + ' hour, works once):\n\n' + link('reset', t) + '\n\nIf you did not ask for this, ignore this mail. Your password is unchanged until the link is used.'); }
  return [200, { ok: true, check: 'mail', delivery: mailer.mode() === 'smtp' ? 'smtp' : 'outbox' }];   // same answer for every address
}
async function reset(b, ip) {
  if (ipBraked(ip)) return [429, { ok: false, why: 'too many tries, wait 15 minutes' }]; note(ipTries, ip);
  load(); const h = sha(b.token || ''), u = db.users.find(x => x.rtok && x.rtok.h === h);
  if (!u || u.rtok.exp < now()) return [400, { ok: false, why: 'link is wrong or too old' }];
  const bad = pwProblem(b.password, u.email); if (bad) return [400, { ok: false, why: bad }];
  const uid = u.id, priorHash = u.ph, ph = await hashPw(b.password);
  // Atomic within this relay process: token may have been used, replaced, expired, or the account deleted while scrypt ran.
  // No await between this comparison and the synchronous atomic file replacement. Multi-process deployments require a transactional shared database.
  load(); const current = db.users.find(x => x.id === uid);
  if (!current || !current.rtok || current.rtok.h !== h || current.rtok.exp < now() || current.ph !== priorHash) return [400, { ok: false, why: 'link is wrong or too old' }];
  current.ph = ph; current.verified = current.verified || now(); delete current.rtok; delete current.vtok;
  db.sessions = db.sessions.filter(s => s.uid !== uid);          // a reset logs every phone out
  mailTries.delete(current.email); save(); audit('reset', uid, ip); return [200, { ok: true }];
}

function blobFile(uid) { return path.join(DATA_DIR(), uid + '.json'); }
// ---- backup files are encrypted (22 Dec 2026): AES-256-GCM, bound to the user id, so a copied or swapped file opens for nobody.
// The key is ACCT_KEY (64 hex characters, in /etc/wolf/wolf.env) or, without it, the file acct-key NEXT TO the data folder, made once by this server.
// It protects copies of the data folder, not a server that is fully taken over. Without the key the backups cannot be opened by anyone.
// Rule: a file that cannot be opened is an error. It is never treated as empty and never overwritten.
const KEY_FILE = () => process.env.ACCT_KEY_FILE || path.join(path.dirname(FILE()), 'acct-key');
class BlobError extends Error { }
const hexKey = (t, from) => { t = String(t).trim(); if (!/^[0-9a-f]{64}$/i.test(t)) throw new BlobError('bad key in ' + from); return Buffer.from(t, 'hex'); };
const parseBlob = t => { let j; try { j = JSON.parse(t); } catch (e) { throw new BlobError('damaged file'); } if (!j || typeof j !== 'object') throw new BlobError('damaged file'); return j; };
function anyEncrypted() {
  let l; try { l = fs.readdirSync(DATA_DIR()); } catch (e) { if (e.code === 'ENOENT') return false; throw new BlobError('data folder not readable'); }
  return l.filter(f => f.endsWith('.json')).some(f => { let t; try { t = fs.readFileSync(path.join(DATA_DIR(), f), 'utf8'); } catch (e) { return e.code !== 'ENOENT'; } return !/^\{"at":/.test(t); });
}
function blobKey(make) {
  if (process.env.ACCT_KEY) return hexKey(process.env.ACCT_KEY, 'ACCT_KEY');
  try { return hexKey(fs.readFileSync(KEY_FILE(), 'utf8'), 'key file'); } catch (e) { if (e instanceof BlobError || e.code !== 'ENOENT') throw e instanceof BlobError ? e : new BlobError('key file not readable'); }
  if (!make || anyEncrypted()) throw new BlobError('key is missing');       // a new key would lock the old backups for good
  const k = crypto.randomBytes(32), t = KEY_FILE() + '.tmp' + process.pid, fd = fs.openSync(t, 'w', 0o600); try { fs.writeSync(fd, k.toString('hex') + '\n'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  try { fs.linkSync(t, KEY_FILE()); } finally { fs.unlinkSync(t); }         // appears whole or not at all, and never replaces a key that is there
  audit('backup-key-made', '', ''); return k;
}
function sealBlob(uid, o) {
  const k = blobKey(true), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv); c.setAAD(Buffer.from('wolf-blob:' + uid));
  const ct = Buffer.concat([c.update(JSON.stringify(o), 'utf8'), c.final()]);
  return JSON.stringify({ v: 1, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), ct: ct.toString('base64') });
}
function readBlob(uid) {
  let t; try { t = fs.readFileSync(blobFile(uid), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw new BlobError('file not readable'); }
  const j = parseBlob(t);
  if (j.v === undefined && typeof j.data === 'string') return { at: +j.at || 0, data: j.data };   // saved before the encryption: still opens, sealed at the next save
  if (j.v !== 1) throw new BlobError('unknown file version');
  const k = blobKey(false);
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(j.iv, 'base64'), { authTagLength: 16 }); d.setAAD(Buffer.from('wolf-blob:' + uid)); d.setAuthTag(Buffer.from(j.tag, 'base64'));
    return JSON.parse(Buffer.concat([d.update(Buffer.from(j.ct, 'base64')), d.final()]).toString('utf8'));
  } catch (e) { throw new BlobError('wrong key or damaged file'); }
}

function sessionApi(dev, sTok, op, b, req) {
  try { return sessionOps(dev, sTok, op, b, req); } catch (e) {
    if (!(e instanceof BlobError)) throw e;
    const ss = sessionOf(dev, sTok); audit('backup-fail', ss ? ss.u.id : '', ''); console.error('accounts backup: ' + e.message);
    return [500, { ok: false, why: 'your saved backup could not be opened on the server. Nothing was changed or deleted. Your data on this phone is safe.' }];
  }
}
function sessionOps(dev, sTok, op, b, req) {
  const ss = sessionOf(dev, sTok); if (!ss) return [401, { ok: false, why: 'please log in' }];
  const { s, u } = ss;
  if (op === 'me') return [200, { ok: true, user: pub(u), session: { id: s.id, exp: s.exp } }];
  if (op === 'logout') { db.sessions = db.sessions.filter(x => x.id !== s.id); save(); return [200, { ok: true }]; }
  if (op === 'sessions') {
    const names = new Map(); try { for (const d of (gate.listDevices ? gate.listDevices() : [])) names.set(d.id, d.name); } catch (e) { }
    return [200, { ok: true, sessions: db.sessions.filter(x => x.uid === u.id).map(x => ({ id: x.id, made: x.made, seen: x.seen, exp: x.exp, ua: x.ua, phone: names.get(x.dev) || '', current: x.id === s.id })) }];
  }
  if (op === 'revoke') { const t = db.sessions.find(x => x.id === b.id && x.uid === u.id); if (!t) return [404, { ok: false, why: 'not found' }]; db.sessions = db.sessions.filter(x => x !== t); save(); return [200, { ok: true }]; }
  if (op === 'revoke-others') { db.sessions = db.sessions.filter(x => x.uid !== u.id || x.id === s.id); save(); return [200, { ok: true }]; }
  if (op === 'export') return [200, { ok: true, user: pub(u), sessions: db.sessions.filter(x => x.uid === u.id).map(x => ({ made: x.made, seen: x.seen, ua: x.ua })), data: readBlob(u.id) }];
  if (op === 'data') { const bl = readBlob(u.id); return [200, { ok: true, at: bl ? bl.at : 0, data: bl ? bl.data : null }]; }
  if (op === 'data-put') {
    const d = typeof b.data === 'string' ? b.data : ''; if (!d || d.length > BLOB_MAX) return [413, { ok: false, why: 'data empty or too big (max 200 KB)' }];
    try { JSON.parse(d); } catch (e) { return [400, { ok: false, why: 'data is not valid' }]; }
    const bl = readBlob(u.id);
    if (bl && !b.force && +b.base !== bl.at) return [409, { ok: false, why: 'newer data exists', at: bl.at }];
    fs.mkdirSync(DATA_DIR(), { recursive: true, mode: 0o700 }); const at = Math.max(now(), (bl ? bl.at : 0) + 1);
    const sealed = sealBlob(u.id, { at, data: d }), tmp = blobFile(u.id) + '.tmp' + process.pid; fs.writeFileSync(tmp, sealed, { mode: 0o600 }); fs.renameSync(tmp, blobFile(u.id));
    return [200, { ok: true, at }];
  }
  return [404, { ok: false, why: 'unknown' }];
}
async function deleteAccount(dev, sTok, b) {
  const ss = sessionOf(dev, sTok); if (!ss) return [401, { ok: false, why: 'please log in' }];
  if (!(await checkPw(b.password, ss.u.ph))) return [403, { ok: false, why: 'wrong password' }];
  // Files first, account last: if anything cannot be removed, say so and keep the login, so the person can try again. Never "deleted" while data is left.
  const uid = ss.u.id, fail = [500, { ok: false, why: 'your data could not be fully deleted, so your account is still here. Please try again later.' }];
  try { fs.unlinkSync(blobFile(uid)); } catch (e) { if (e.code !== 'ENOENT') { audit('delete-fail', uid, ''); return fail; } }
  try { require('./rooms').purgeUser(uid); } catch (e) { if (!(e.code === 'MODULE_NOT_FOUND' && /rooms/.test(e.message))) { audit('delete-fail', uid, ''); return fail; } }
  db.users = db.users.filter(x => x.id !== uid); db.sessions = db.sessions.filter(x => x.uid !== uid); save(); audit('delete', uid, '');
  return [200, { ok: true }];
}

async function changePassword(dev, sTok, b) {
  const ss = sessionOf(dev, sTok); if (!ss) return [401, { ok: false, why: 'please log in' }];
  if (!(await checkPw(b.old, ss.u.ph))) return [403, { ok: false, why: 'wrong password' }];
  const bad = pwProblem(b.password, ss.u.email); if (bad) return [400, { ok: false, why: bad }];
  ss.u.ph = await hashPw(b.password); db.sessions = db.sessions.filter(x => x.uid !== ss.u.id || x.id === ss.s.id);   // every other phone is logged out
  save(); audit('password', ss.u.id, ''); return [200, { ok: true }];
}
// Owner's phone only, and only while no mail provider is set up: people who signed up on an approved phone and wait to be let in.
// The owner knows them (she gave that phone its code), so her yes replaces the confirm link. The password stays unknown to her.
function pending(dev) {
  if (dev.role !== 'owner') return [403, { ok: false, why: 'owner only' }]; if (mailer.mode() === 'smtp') return [200, { ok: true, items: [] }];
  const names = new Map(); try { for (const d of (gate.listDevices ? gate.listDevices() : [])) names.set(d.id, d.name); } catch (e) { }
  load(); return [200, { ok: true, items: db.users.filter(u => !u.verified).slice(-50).map(u => ({ id: u.id, email: u.email, phone: names.get(u.dev) || '', at: u.made })) }];
}
function confirm(dev, b, ip) {
  if (dev.role !== 'owner') return [403, { ok: false, why: 'owner only' }]; if (mailer.mode() === 'smtp') return [400, { ok: false, why: 'e-mail links are switched on, so the person confirms it themselves' }];
  load(); const u = db.users.find(x => x.id === b.id && !x.verified); if (!u) return [404, { ok: false, why: 'not found' }];
  if (b.no) { db.users = db.users.filter(x => x !== u); save(); audit('owner-refused', u.id, ip); return [200, { ok: true }]; }
  u.verified = now(); u.by = 'owner'; delete u.vtok; save(); audit('owner-confirmed', u.id, ip); return [200, { ok: true }];
}
const bearer = req => { const a = req.headers.authorization || ''; return a.startsWith('Bearer ') ? a.slice(7).trim() : ''; };
function readBody(req) {
  return new Promise(res => { let s = ''; req.on('data', c => { s += c; if (s.length > BLOB_MAX + 2048) req.destroy(); }); req.on('end', () => { try { res(JSON.parse(s || '{}')); } catch (e) { res({}); } }); req.on('error', () => res({})); });
}
// handles /acct/*
function handle(req, res, u) {
  res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
  const send = ([c, j]) => { res.statusCode = c; res.end(JSON.stringify(j)); };
  const op = u.pathname.slice(6), dev = gate.deviceByToken(bearer(req)), ip = gate.ipOf(req), ua = req.headers['user-agent'];
  if (!dev || dev.off) { send([401, { ok: false, why: 'no access' }]); return true; }
  const sTok = String(req.headers['x-wolf-session'] || '');
  const GETS = ['me', 'sessions', 'export', 'data'];
  if (req.method === 'GET' && GETS.includes(op)) { send(sessionApi(dev, sTok, op, {}, req)); return true; }
  if (req.method !== 'POST') { send([405, { ok: false }]); return true; }
  readBody(req).then(async b => {
    try {
      if (op === 'signup') return send(await signup(dev, b, ip));
      if (op === 'pending') return send(pending(dev));
      if (op === 'confirm') return send(confirm(dev, b, ip));
      if (op === 'verify') return send(await verify(b, ip));
      if (op === 'login') return send(await login(dev, b, ip, ua));
      if (op === 'forgot') return send(await forgot(b, ip));
      if (op === 'reset') return send(await reset(b, ip));
      if (op === 'delete') return send(await deleteAccount(dev, sTok, b));
      if (op === 'password') return send(await changePassword(dev, sTok, b));
      return send(sessionApi(dev, sTok, op, b, req));
    } catch (e) { send([500, { ok: false, why: 'server error' }]); }
  });
  return true;
}

module.exports = { pending, confirm, changePassword, handle, signup, verify, login, forgot, reset, sessionApi, deleteAccount, sessionOf, pwProblem,
  _reset: () => { db = null; dbM = 0; ipTries.clear(); mailTries.clear(); mailTo.clear(); } };

// command line on the server:  node accounts.js outbox   -> prints mails that could not be sent (no MAIL_URL yet)
if (require.main === module) {
  if (process.argv[2] === 'outbox') { const f = process.env.ACCT_OUTBOX || path.join(path.dirname(FILE()), 'outbox.log'); try { process.stdout.write(fs.readFileSync(f, 'utf8')); } catch (e) { console.log('outbox is empty'); } }
  else console.log('usage: node accounts.js outbox');
}
