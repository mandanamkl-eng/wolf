'use strict';
// WOLF data vault (owner, 17 Dec 2026): "the data must be closed: only read from my own server, only with the key of the
// phones I allowed". The GitHub jobs no longer commit data to the public repo; they send it here instead.
//
// - GET  /data/<path>        app data for approved phones only (device key from gate.js, header or ?k=)
// - GET  /vault/manifest     {path: sha256} of every file            (GitHub job only)
// - GET  /vault/pull?p=..    tar.gz of the files under a folder     (GitHub job only)
// - POST /vault/push?p=..    tar.gz of changed files, written atomically (GitHub job only)
// A "GitHub job" proves itself with a GitHub Actions OIDC token: signed by GitHub, for this repo (owner id checked),
// branch main, audience "wolf-vault". No shared secret to copy anywhere.
// Folders: trade/ (the WOLF Trade app data), root/ (Value Hunter page data), wide/ (search data for the other stocks).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const DIR = path.resolve(process.env.DATA_DIR || '/var/lib/wolf/data');
const REPO = process.env.VAULT_REPO || 'mandanamkl-eng/wolf';
const OWNER_ID = process.env.VAULT_OWNER_ID || '343458613';
const AUD = 'wolf-vault';
const ISS = 'https://token.actions.githubusercontent.com';
const JWKS_URL = process.env.VAULT_JWKS_URL || ISS + '/.well-known/jwks';   // override only for local tests
const PREFIXES = ['trade', 'root', 'wide'];

// ---------- manifest (sha256 of every file) ----------
const man = new Map();   // rel -> sha
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
function walk(d, out = []) {
  let a = []; try { a = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of a) { if (e.name.startsWith('.')) continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p, out); else if (e.isFile() && !e.name.includes('.tmp')) out.push(p); }
  return out;
}
function scan() { man.clear(); for (const f of walk(DIR)) { try { man.set(path.relative(DIR, f).split(path.sep).join('/'), sha(fs.readFileSync(f))); } catch (e) { } } }
const safeRel = r => typeof r === 'string' && r.length < 300 && /^[A-Za-z0-9._\-/]+$/.test(r) && !r.split('/').some(x => x === '' || x === '.' || x === '..');

// ---------- GitHub OIDC ----------
let jwks = null, jwksAt = 0;
async function keyFor(kid) {
  if (!jwks || !jwks[kid] && Date.now() - jwksAt > 60000 || Date.now() - jwksAt > 3600000) {
    const j = await (await fetch(JWKS_URL, { signal: AbortSignal.timeout(10000) })).json();
    jwks = {}; for (const k of j.keys || []) jwks[k.kid] = crypto.createPublicKey({ key: k, format: 'jwk' }); jwksAt = Date.now();
  }
  return jwks[kid];
}
const b64j = s => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
async function verifyOidc(tok, now = Date.now() / 1000, getKey = keyFor) {
  const p = String(tok || '').split('.'); if (p.length !== 3) return null;
  let h, c; try { h = b64j(p[0]); c = b64j(p[1]); } catch (e) { return null; }
  if (h.alg !== 'RS256' || !h.kid) return null;
  const k = await getKey(h.kid); if (!k) return null;
  if (!crypto.verify('RSA-SHA256', Buffer.from(p[0] + '.' + p[1]), k, Buffer.from(p[2], 'base64url'))) return null;
  const aud = [].concat(c.aud);
  if (c.iss !== ISS || !aud.includes(AUD) || !(c.exp > now) || (c.nbf && c.nbf > now + 60)) return null;
  if (c.repository !== REPO || String(c.repository_owner_id) !== OWNER_ID || c.ref !== 'refs/heads/main') return null;
  if (!['schedule', 'workflow_dispatch', 'push'].includes(c.event_name)) return null;
  return c;
}

// ---------- tar helpers ----------
function tarOut(res, cwd, files) {
  res.setHeader('Content-Type', 'application/gzip');
  if (!files.length) return res.end(require('zlib').gzipSync(Buffer.alloc(1024)));   // empty archive (tar refuses to make one)
  const t = spawn('tar', ['-czf', '-', '--null', '-T', '-'], { cwd });
  t.stdout.pipe(res); t.stdin.end(files.map(f => f + '\0').join(''));
  t.on('error', () => { try { res.destroy(); } catch (e) { } });
}
function untar(buf, into) {
  return new Promise((ok, bad) => {
    const t = spawn('tar', ['-xzf', '-', '--no-same-owner', '--no-same-permissions', '-C', into]);
    let err = ''; t.stderr.on('data', d => { err += d; });
    t.on('close', c => c === 0 ? ok() : bad(new Error('tar ' + c + ' ' + err.slice(0, 200)))); t.on('error', bad);
    t.stdin.end(buf);
  });
}
async function readAll(req, max) {
  const a = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > max) throw new Error('too big'); a.push(c); }
  return Buffer.concat(a);
}
// Who wants to know at once that a file has changed (30 Dec 2026): relay.js tells the open apps, so that a new signal does not wait for their next question.
// Only files whose content is really different are named, and only after the whole upload stands in its place.
let onChange = null; const watch = f => { onChange = f; };
let pushing = Promise.resolve();
async function doPush(buf, prefix) {
  const tmp = fs.mkdtempSync(path.join(DIR, '.in-')), ch = [];
  try {
    await untar(buf, tmp);
    let n = 0;
    for (const f of walk(tmp)) {
      const st = fs.lstatSync(f); if (!st.isFile()) continue;
      const rel = prefix + '/' + path.relative(tmp, f).split(path.sep).join('/');
      if (!safeRel(rel)) continue;
      const dst = path.join(DIR, rel); fs.mkdirSync(path.dirname(dst), { recursive: true });
      const b = fs.readFileSync(f); fs.writeFileSync(dst + '.tmp', b); fs.renameSync(dst + '.tmp', dst);
      const h = sha(b); if (man.get(rel) !== h) ch.push(rel);
      man.set(rel, h); n++;
    }
    return n;
  } finally {
    if (ch.length && onChange) try { onChange(ch.map(rel => ({ rel, m: Math.floor(fs.statSync(path.join(DIR, rel)).mtimeMs / 1000) * 1000 }))); } catch (e) { console.error('vault watch:', e.message); }   // m = the same second as Last-Modified
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// ---------- HTTP ----------
const TYPES = { '.json': 'application/json', '.txt': 'text/plain', '.csv': 'text/csv' };
// "Has this file changed?" (engineering review, 19 Dec 2026). Every phone asked for the 1.8 MB signal file every 2 minutes and got
// all of it again, changed or not. Now each answer carries a short fingerprint of the file (ETag) and its change time. The phone
// sends the fingerprint back with the next request; if the file is the same the server answers "304 not changed" with no body.
// The access check still runs on EVERY request, also on a 304: a phone whose access was taken back gets 401, never a 304.
const etagOf = (rel, st) => 'W/"' + (man.get(rel) ? man.get(rel).slice(0, 20) : st.size.toString(36) + '-' + Math.round(st.mtimeMs).toString(36)) + '"';
const tagCore = t => String(t).trim().replace(/^W\//, '').replace(/^"|"$/g, '').replace(/-(gzip|br|zstd)$/, '');   // the web server in front may add "-gzip"
function notChanged(req, tag, st) {
  const inm = req.headers['if-none-match'];
  if (inm) return String(inm).split(',').some(x => x.trim() === '*' || tagCore(x) === tagCore(tag));
  const ims = Date.parse(req.headers['if-modified-since'] || '');
  return !!ims && Math.floor(st.mtimeMs / 1000) * 1000 <= ims;
}
function serveData(req, res, u, allowed, keyOf) {
  let rel = ''; try { rel = decodeURIComponent(u.pathname.slice('/data/'.length)); } catch (e) { }
  res.setHeader('Cache-Control', 'no-store');
  if (!allowed(keyOf(req, u))) { res.statusCode = 401; res.setHeader('Content-Type', 'application/json'); return res.end('{"ok":false,"why":"no access"}'); }
  if (!['GET', 'HEAD'].includes(req.method)) { res.statusCode = 405; return res.end('{}'); }
  if (!safeRel(rel) || !PREFIXES.includes(rel.split('/')[0])) { res.statusCode = 404; return res.end('not found'); }
  const f = path.join(DIR, rel);
  fs.stat(f, (e, st) => {
    if (e || !st.isFile()) { res.statusCode = 404; return res.end('not found'); }
    const tag = etagOf(rel, st);
    // private = only this phone's own browser may keep it; no-cache = it must ask the server (with its key) before every use
    res.setHeader('Cache-Control', 'private, no-cache');
    res.setHeader('Vary', 'Origin, Authorization');
    res.setHeader('ETag', tag);
    res.setHeader('Last-Modified', new Date(Math.floor(st.mtimeMs / 1000) * 1000).toUTCString());
    if (notChanged(req, tag, st)) { res.statusCode = 304; return res.end(); }
    res.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream');
    res.setHeader('Content-Length', st.size);
    if (req.method === 'HEAD') return res.end();
    const rs = fs.createReadStream(f);
    rs.on('error', () => { try { res.destroy(); } catch (x) { } });
    rs.pipe(res);
  });
}
async function vaultApi(req, res, u, extra) {
  res.setHeader('Cache-Control', 'no-store');
  const a = req.headers.authorization || '';
  const c = await verifyOidc(a.startsWith('Bearer ') ? a.slice(7) : '').catch(() => null);
  if (!c) { res.statusCode = 401; return res.end('{"ok":false,"why":"github job only"}'); }
  const op = u.pathname.slice('/vault/'.length), prefix = u.searchParams.get('p') || '';
  // which phones have access right now (ids only, no keys): the alert sender uses it so a phone that lost access gets no alerts
  if (op === 'devices' && req.method === 'GET' && extra && extra.activeIds) { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ ok: true, ids: extra.activeIds() })); }
  if (op === 'manifest') { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify(Object.fromEntries(man))); }
  if (!PREFIXES.includes(prefix)) { res.statusCode = 400; return res.end('{"ok":false,"why":"bad folder"}'); }
  if (op === 'pull' && req.method === 'GET') {
    const skip = (u.searchParams.get('skip') || '').split(',').filter(Boolean), only = (u.searchParams.get('only') || '').split(',').filter(Boolean);
    const files = [...man.keys()].filter(r => r.startsWith(prefix + '/')).map(r => r.slice(prefix.length + 1))
      .filter(r => !skip.some(s => r.startsWith(s))).filter(r => !only.length || only.includes(r));
    return tarOut(res, path.join(DIR, prefix), files);
  }
  if (op === 'push' && req.method === 'POST') {
    try {
      const buf = await readAll(req, 300 * 1024 * 1024);
      const n = await (pushing = pushing.then(() => doPush(buf, prefix), () => doPush(buf, prefix)));
      res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ ok: true, files: n }));
    } catch (e) { console.log('vault push failed:', String(e && e.message).slice(0, 200)); res.statusCode = e && e.message === 'too big' ? 413 : 500; return res.end(JSON.stringify({ ok: false, why: e && e.message === 'too big' ? 'too big' : 'server error' })); }
  }
  res.statusCode = 404; res.end('{}');
}
function init() { fs.mkdirSync(DIR, { recursive: true }); scan(); }
const readLocal = rel => { try { return fs.readFileSync(path.join(DIR, rel), 'utf8'); } catch (e) { return null; } };
// ---------- care ----------
// Faults of all phones in one list, and one sealed backup per user (29 Dec 2026; scorecard rows 13 and 14).
// Only phones with WOLF access may write (device key in the Authorization header, the same rule as the data). Only the OWNER's phone reads the fault list.
//   POST /care/err   {e:[{k,m,b,p,n,t}]}   a phone reports faults: kind, text, build, page, how often, when. No names, amounts or trades (the app removes them, and so does clean() here).
//   POST /care/list  {}                    owner: every different fault, newest first, with the names the owner gave the phones
//   POST /care/clear {}                    owner: empty the list
//   POST /care/drop  {m,b}                 owner: take one test report out of the list
//   POST /care/put   {id, blob}            one sealed backup. id and key are both made from the recovery code on the phone; the server sees neither code nor key
//   POST /care/get   {id}                  the sealed backup, for the second phone
// Lives in this file because the updater on the server installs only the files it already knows; a new file would need a command by hand.
const care = (() => {
  const DIR = process.env.CARE_DIR || '/var/lib/wolf/care';
  const MAXE = 500, MAXB = 400 * 1024, DAY = 864e5, PER_DAY = 400, KEEP = 400 * DAY;
  let E = null; const cnt = new Map(), tries = new Map();
  const file = () => path.join(DIR, 'errors.json');
  const load = () => { if (E) return E; try { E = JSON.parse(fs.readFileSync(file(), 'utf8')); if (!Array.isArray(E)) E = []; } catch (e) { E = []; } return E; };
  const put = (f, b) => { fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); fs.writeFileSync(f + '.tmp', b, { mode: 0o600 }); fs.renameSync(f + '.tmp', f); };
  let tm = 0; const save = () => { if (tm) return; tm = setTimeout(() => { tm = 0; try { put(file(), JSON.stringify(E)); } catch (e) { console.error('care:', e.message); } }, 2000); if (tm.unref) tm.unref(); };
  const clean = (t, n) => String(t == null ? '' : t).replace(/[\x00-\x1f]/g, ' ').replace(/https?:\/\/\S+/g, '(address)').replace(/\S+@\S+\.\S+/g, '(mail)').slice(0, n);
  const many = (M, k, max, ms, t = Date.now()) => { if (M.size > 5000) M.clear(); const r = M.get(k); if (!r || t - r[0] > ms) { M.set(k, [t, 1]); return false; } return ++r[1] > max; };
  function body(req, max) { return new Promise((ok, bad) => { let n = 0; const a = []; req.on('data', c => { n += c.length; if (n > max) { bad(Object.assign(new Error('too big'), { code: 413 })); req.destroy(); } else a.push(c); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(a).toString('utf8') || '{}')); } catch (e) { bad(Object.assign(new Error('bad json'), { code: 400 })); } }); req.on('error', bad); }); }
  const okId = id => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id);

  // exactly what seal() in the app writes and nothing beside it: one more name, or anything readable where the locked text belongs, is refused
  const B64 = /^[A-Za-z0-9+/]+={0,2}$/, b64 = (x, lo, hi) => typeof x === 'string' && x.length >= lo && x.length <= hi && x.length % 4 === 0 && B64.test(x);
  const SHAPE = { app: x => x === 'WOLF Trade', sealed: x => x === 1, v: x => /^\d{10,13}$/.test(String(x)) && (typeof x === 'number' || typeof x === 'string'), at: x => typeof x === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/.test(x), it: x => Number.isInteger(x) && x >= 100000 && x <= 5000000,
    salt: x => b64(x, 24, 24), iv: x => b64(x, 16, 16), ct: x => b64(x, 24, MAXB) && !Buffer.from(x, 'base64').subarray(0, 64).every(c => c > 31 && c < 127 || c === 10 || c === 13 || c === 9) };   // locked text looks random: plain text in base64 is refused too
  function isSealed(t) { if (typeof t !== 'string' || t.length > MAXB) return false; let s; try { s = JSON.parse(t); } catch (e) { return false; }
    return !!s && typeof s === 'object' && !Array.isArray(s) && Object.keys(s).length === Object.keys(SHAPE).length && Object.keys(SHAPE).every(k => Object.hasOwn(s, k) && SHAPE[k](s[k])) && JSON.stringify(s) === t; }   // the last test: no doubled names or hidden spaces either

  async function handle(req, res, u, dev) {
    res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
    const send = (c, j) => { res.statusCode = c; res.end(JSON.stringify(j)); };
    if (!dev || dev.off) return send(401, { ok: false, why: 'no access' });
    if (req.method !== 'POST') return send(405, { ok: false });
    const op = u.pathname.slice('/care/'.length);
    let b; try { b = await body(req, op === 'put' ? MAXB + 2048 : 32 * 1024); } catch (e) { return send(e.code || 400, { ok: false, why: e.message }); }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return send(400, { ok: false, why: 'bad json' });
    if (op === 'err') {
      if (many(cnt, dev.id, PER_DAY, DAY)) return send(429, { ok: false, why: 'too many' });
      const L = load(), now = Date.now();
      for (const x of (Array.isArray(b.e) ? b.e : []).slice(0, 20)) {
        const m = clean(x && x.m, 160), v = clean(x && x.b, 14).replace(/\D/g, ''), k = ['fault', 'file', 'caught'].includes(x && x.k) ? x.k : 'fault'; if (!m) continue;
        const n = Math.max(1, Math.min(1e6, +x.n || 1)); let o = L.find(y => y.m === m && y.b === v && y.k === k);
        if (!o) { o = { k, m, b: v, p: clean(x.p, 12), d: {}, t0: now, t: now }; L.push(o); }
        o.d[dev.id] = n; o.t = now;   // n is the phone's own count so far, not an addition
      }
      if (L.length > MAXE) { L.sort((a, c) => a.t - c.t); E = L.slice(-MAXE); }
      save(); return send(200, { ok: true });
    }
    if (op === 'list' || op === 'clear' || op === 'drop') {
      if (dev.role !== 'owner') return send(403, { ok: false, why: 'owner only' });
      if (op === 'clear') { E = []; save(); return send(200, { ok: true }); }
      if (op === 'drop') { const L = load(), n = L.length; E = L.filter(o => !(o.m === b.m && o.b === b.b && /^Test report at \d\d:\d\d, nothing is wrong$/.test(o.m))); if (E.length < n) save(); return send(200, { ok: true, n: n - E.length }); }   // one test report, never a real fault
      const nm = handle.names ? handle.names() : {};
      return send(200, { ok: true, e: load().slice().sort((a, c) => c.t - a.t).slice(0, 200).map(o => ({ k: o.k, m: o.m, b: o.b, p: o.p, t: o.t, n: Object.values(o.d).reduce((a, c) => a + c, 0), who: Object.keys(o.d).map(i => nm[i] || 'a phone').slice(0, 8) })) });
    }
    if (op === 'put' || op === 'get') {
      if (!okId(b.id)) return send(400, { ok: false, why: 'bad id' });
      if (many(tries, dev.id, 60, 36e5)) return send(429, { ok: false, why: 'too many' });
      const f = path.join(DIR, 'seal', b.id + '.json');
      if (op === 'get') { try { return send(200, { ok: true, blob: fs.readFileSync(f, 'utf8'), at: Math.round(fs.statSync(f).mtimeMs) }); } catch (e) { return send(404, { ok: false, why: 'no backup for this code' }); } }
      if (!isSealed(b.blob)) return send(400, { ok: false, why: 'not a sealed backup' });   // never an open one
      try { sweep(); const own = path.join(DIR, 'own-' + crypto.createHash('sha256').update(String(dev.id)).digest('hex').slice(0, 16)); let old = ''; try { old = fs.readFileSync(own, 'utf8'); } catch (e) { }
        put(f, b.blob); if (old !== b.id) { put(own, b.id); if (okId(old)) try { fs.unlinkSync(path.join(DIR, 'seal', old + '.json')); } catch (e) { } } } catch (e) { console.error('care:', e.message); return send(500, { ok: false, why: 'not saved' }); }
      return send(200, { ok: true, at: Date.now() });
    }
    return send(404, { ok: false });
  }
  let swept = 0; function sweep() { if (Date.now() - swept < DAY) return; swept = Date.now(); try { for (const f of fs.readdirSync(path.join(DIR, 'seal'))) { const p = path.join(DIR, 'seal', f); if (Date.now() - fs.statSync(p).mtimeMs > KEEP) fs.unlinkSync(p); } } catch (e) { } }
  return { handle, _reset: () => { E = null; cnt.clear(); tries.clear(); } };
})();
module.exports = { init, watch, doPush, serveData, vaultApi, verifyOidc, readLocal, man, scan, DIR, etagOf, notChanged, care };
