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
let pushing = Promise.resolve();
async function doPush(buf, prefix) {
  const tmp = fs.mkdtempSync(path.join(DIR, '.in-'));
  try {
    await untar(buf, tmp);
    let n = 0;
    for (const f of walk(tmp)) {
      const st = fs.lstatSync(f); if (!st.isFile()) continue;
      const rel = prefix + '/' + path.relative(tmp, f).split(path.sep).join('/');
      if (!safeRel(rel)) continue;
      const dst = path.join(DIR, rel); fs.mkdirSync(path.dirname(dst), { recursive: true });
      const b = fs.readFileSync(f); fs.writeFileSync(dst + '.tmp', b); fs.renameSync(dst + '.tmp', dst);
      man.set(rel, sha(b)); n++;
    }
    return n;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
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
module.exports = { init, serveData, vaultApi, verifyOidc, readLocal, man, scan, DIR, etagOf, notChanged };
