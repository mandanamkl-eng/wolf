// The move from the push worker installed on 25 Dec 2026 to this one, and back (coordinator, 29 Dec 2026): no registered phone may miss an alert.
// node worker_move_test.mjs <file of the worker installed today>      invented phones, no network
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { spawnSync } from 'node:child_process';
const load = async f => { const t = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'w-')), 'w.mjs'); fs.copyFileSync(f, t); return (await import(pathToFileURL(t).href)).default };
if (!process.argv[2]) { console.log('worker move: not run, needs the installed worker as a file'); process.exit(0) }
const OLD = await load(process.argv[2]), NEW = await load(new URL('../push/worker.js', import.meta.url).pathname);
let P = 0, F = 0; const ok = (c, m) => { if (c) P++; else { F++; console.log('FAIL', m) } };
const kv = new Map(), env = { READ_KEY: 'k', SUBS: { get: async k => kv.get(k) ?? null, put: async (k, v) => kv.set(k, v), delete: async k => kv.delete(k), list: async ({ prefix }) => ({ keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) } };
let mode = 'up'; globalThis.__gateFetch = async (u, o) => { if (mode === 'down') throw new Error('net'); const k = o.headers.Authorization.slice(7); return k.startsWith('GOOD') ? Response.json({ ok: true, id: 'id-' + k[4] }) : Response.json({ ok: false }, { status: 401 }) };
const call = async (W, p, b, h = {}) => { const r = await W.fetch(new Request('https://w' + p, { method: b ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }), env); return [r.status, await r.json()] };
const body = i => ({ sub: { endpoint: 'https://push.example/' + i, keys: { p256dh: 'p' + i, auth: 'a' } }, lang: 'en', fav: ['MU'], pos: ['KO|m4|2026-12-28'], own: [{ id: 'S|MU|abc', t: 'MU', px: 100, tp: 5 }], np: { lv: ['S', 'A', 'P'], turn: true }, dk: 'GOOD' + i + 'x'.repeat(30) });
const subs = async W => (await call(W, '/subs', null, { 'X-Key': 'k' }))[1].subs;
// what the sender (pushlib.py) does with this list: who gets a buy and an info alert, with PUSH_ALLOW_LEGACY=1 as today
const PY = `import sys,json,io,os,types,urllib.request
sys.path.insert(0,sys.argv[1]);D=json.load(sys.stdin);sent=[]
m=types.ModuleType('pywebpush');m.webpush=lambda **k:sent.append(k['subscription_info']['endpoint'][-1]);m.WebPushException=Exception;sys.modules['pywebpush']=m
import pushlib;pushlib.gate_ids=lambda:set(D['ids']);pushlib.ntfy_all=lambda m:None;pushlib.log_alerts=lambda *a,**k:None
urllib.request.urlopen=lambda *a,**k:io.BytesIO(json.dumps({'subs':D['subs']}).encode())
os.environ.update(PUSH_URL='https://x',PUSH_KEY='k',VAPID_PRIV='p',PUSH_ALLOW_LEGACY=D['legacy'],WOLF_ACCESS_FILE=os.devnull+'x')
o=sys.stdout;sys.stdout=io.StringIO();pushlib.webpush_all([dict(kind='buy',title='x',body='y',sym='KO'),dict(kind='look',info=1,title='t',body='y',sym='MU')]);sys.stdout=o;print(''.join(sorted(sent)))`;
const send = (L, ids, legacy = '1') => { const r = spawnSync('python3', ['-c', PY, new URL('..', import.meta.url).pathname], { input: JSON.stringify({ subs: L, ids, legacy }), encoding: 'utf8' }); if (r.status) console.log(r.stderr.slice(-400)); return r.stdout.trim() };
const ALL = [1, 2, 3, 4, 5, 6, 7], ids = ALL.map(i => 'id-' + i), TWICE = '11223344556677';
for (const i of ALL) await call(OLD, '/sub', body(i));
let a = await subs(OLD); ok(a.length === 7 && a.every(s => !s.dev && s.np.turn === true), 'today: seven phones, none with an id'); ok(send(a, ids) === TWICE, 'today: every phone gets the buy and the info alert');
await call(OLD, '/fired', { id: a[0].id, keys: ['S|MU|abc|tp|x'] }, { 'X-Key': 'k' }); a = await subs(OLD); const before = JSON.stringify([...kv]);
let b = await subs(NEW); ok(JSON.stringify(b) === JSON.stringify(a) && JSON.stringify([...kv]) === before, 'right after the installation the list is the same, byte for byte'); ok(send(b, ids) === TWICE, 'before anybody opens WOLF: all seven still get both');
let [s] = await call(NEW, '/sub', body(3)); b = await subs(NEW); let c = b.find(x => x.sub.endpoint.endsWith('/3')); ok(s === 200 && c.dev === 'id-3' && c.np.turn === true && b.filter(x => x.dev).length === 1, 'phone 3 opens WOLF: it gets its id, Info alerts stay on'); ok(send(b, ids) === TWICE, 'one with an id, six without: all seven still get both');
mode = 'down'; [s] = await call(NEW, '/sub', body(4)); mode = 'up'; ok(s === 503 && send(await subs(NEW), ids) === TWICE, 'opened while the WOLF server is down: the old registration stays and still gets both');
for (const i of ALL) await call(NEW, '/sub', body(i)); b = await subs(NEW); ok(b.length === 7 && b.every(x => x.dev && x.np.turn) && b.some(x => x.fired.length === 1), 'all opened: seven ids, nothing registered twice, what was said is remembered');
ok(send(b, ids, '0') === TWICE, 'then PUSH_ALLOW_LEGACY can go off'); ok(send(b, ids.slice(1)) === TWICE.slice(2), 'access taken back from phone 1: it gets nothing more');
// the undo
ok(send(await subs(OLD), ids) === TWICE, 'old worker put back: all seven still get both'); [s] = await call(OLD, '/sub', body(5)); b = await subs(OLD); ok(s === 200 && b.length === 7 && send(b, ids) === TWICE, 'after the undo a phone can register again and all seven get both');
console.log(`worker move: ${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
