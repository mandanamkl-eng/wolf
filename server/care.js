// Faults of all phones in one list, and one sealed backup per user (29 Dec 2026; scorecard rows 13 and 14).
// Only phones with WOLF access may write (device key in the Authorization header, the same rule as the data). Only the OWNER's phone reads the fault list.
//   POST /care/err   {e:[{k,m,b,p,n,t}]}   a phone reports faults: kind, text, build, page, how often, when. No names, amounts or trades (the app removes them, and so does clean() here).
//   POST /care/list  {}                    owner: every different fault, newest first, with the names the owner gave the phones
//   POST /care/clear {}                    owner: empty the list
//   POST /care/put   {id, blob}            one sealed backup. id and key are both made from the recovery code on the phone; the server sees neither code nor key
//   POST /care/get   {id}                  the sealed backup, for the second phone
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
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

async function handle(req, res, u, dev) {
  res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
  const send = (c, j) => { res.statusCode = c; res.end(JSON.stringify(j)); };
  if (!dev || dev.off) return send(401, { ok: false, why: 'no access' });
  if (req.method !== 'POST') return send(405, { ok: false });
  const op = u.pathname.slice('/care/'.length);
  let b; try { b = await body(req, op === 'put' ? MAXB + 2048 : 32 * 1024); } catch (e) { return send(e.code || 400, { ok: false, why: e.message }); }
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
  if (op === 'list' || op === 'clear') {
    if (dev.role !== 'owner') return send(403, { ok: false, why: 'owner only' });
    if (op === 'clear') { E = []; save(); return send(200, { ok: true }); }
    const nm = handle.names ? handle.names() : {};
    return send(200, { ok: true, e: load().slice().sort((a, c) => c.t - a.t).slice(0, 200).map(o => ({ k: o.k, m: o.m, b: o.b, p: o.p, t: o.t, n: Object.values(o.d).reduce((a, c) => a + c, 0), who: Object.keys(o.d).map(i => nm[i] || 'a phone').slice(0, 8) })) });
  }
  if (op === 'put' || op === 'get') {
    if (!okId(b.id)) return send(400, { ok: false, why: 'bad id' });
    if (many(tries, dev.id, 60, 36e5)) return send(429, { ok: false, why: 'too many' });
    const f = path.join(DIR, 'seal', b.id + '.json');
    if (op === 'get') { try { return send(200, { ok: true, blob: fs.readFileSync(f, 'utf8'), at: Math.round(fs.statSync(f).mtimeMs) }); } catch (e) { return send(404, { ok: false, why: 'no backup for this code' }); } }
    let s; try { s = JSON.parse(b.blob); } catch (e) { } if (typeof b.blob !== 'string' || b.blob.length > MAXB || !s || s.sealed !== 1 || !s.ct) return send(400, { ok: false, why: 'not a sealed backup' });   // never an open one
    try { sweep(); const own = path.join(DIR, 'own-' + crypto.createHash('sha256').update(String(dev.id)).digest('hex').slice(0, 16)); let old = ''; try { old = fs.readFileSync(own, 'utf8'); } catch (e) { }
      put(f, b.blob); if (old !== b.id) { put(own, b.id); if (okId(old)) try { fs.unlinkSync(path.join(DIR, 'seal', old + '.json')); } catch (e) { } } } catch (e) { console.error('care:', e.message); return send(500, { ok: false, why: 'not saved' }); }
    return send(200, { ok: true, at: Date.now() });
  }
  return send(404, { ok: false });
}
let swept = 0; function sweep() { if (Date.now() - swept < DAY) return; swept = Date.now(); try { for (const f of fs.readdirSync(path.join(DIR, 'seal'))) { const p = path.join(DIR, 'seal', f); if (Date.now() - fs.statSync(p).mtimeMs > KEEP) fs.unlinkSync(p); } } catch (e) { } }
module.exports = { handle, _reset: () => { E = null; cnt.clear(); tries.clear(); } };
