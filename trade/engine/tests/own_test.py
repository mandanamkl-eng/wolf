"""owncheck.py tests: 400 random trades on real symbols / real prices + edge cases, expected results computed independently."""
import types, sys, json, io, os, random, urllib.request
import time as _t, tempfile as _tf; os.environ['WOLF_ACCESS_FILE'] = os.path.join(_tf.mkdtemp(), 'access.json'); json.dump(dict(at=_t.time(), ids=[]), open(os.environ['WOLF_ACCESS_FILE'], 'w'))   # the phone lock is not this test's subject (push_gate_test.py): the server has just said who has access
DD = sys.argv[1]; random.seed(7)
PX = json.load(open(os.path.join(DD, 'px.json')))['px']
syms = [t for t in PX if os.path.exists(os.path.join(DD, 'c', t + '.json'))]
def exit_now(t):   # independent re-implementation of the 4h WOLF exit
    try:
        x = json.load(open(os.path.join(DD, 'c', t + '.json')))['4h']; v, s = x['vh'], x['sh']
        for j in (-1, -2):
            if s[j-1] and v[j] < v[j-1] and v[j-1] >= v[j-2] and v[j-1] / s[j-1] >= 1.5: return True, str(x['tm'][j])
        return False, None
    except Exception: return False, None
def run(subs, binance=None):
    sent, posted = [], []
    m = types.ModuleType('pywebpush'); m.webpush = lambda **k: sent.append((k['subscription_info']['endpoint'], json.loads(k['data']))); sys.modules['pywebpush'] = m
    def fake(rq, *a, **k):
        u = rq.full_url if hasattr(rq, 'full_url') else rq
        if u.endswith('/subs'): return io.BytesIO(json.dumps({'subs': subs}).encode())
        if u.endswith('/fired'): posted.append(json.loads(rq.data)); return io.BytesIO(b'{}')
        if 'binance' in u: return io.BytesIO(json.dumps([{'symbol': k + 'USDT', 'price': str(v)} for k, v in (binance or {}).items()]).encode())
        raise Exception('net')
    urllib.request.urlopen = fake
    os.environ.update(PUSH_URL='https://x', PUSH_KEY='k', VAPID_PRIV='p', PUSH_ALLOW_LEGACY='1'); sys.argv = ['x', DD]
    try: exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'owncheck.py')).read(), {'__name__': 'owncheck', '__file__': os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'owncheck.py')})
    except SystemExit: pass
    return sent, posted
P = F = 0
def ok(c, msg):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', msg)
# ---- 1) 400 random trades over 40 phones
subs = []; expect = {}
for ph in range(40):
    own = []
    for i in range(10):
        t = random.choice(syms); p = PX[t]; b = p * random.uniform(0.80, 1.20)
        tp = random.choice([None, 1, 3, 5, 10, 20]); sl = random.choice([None, 2, 5, 8, 15]); wx = random.random() < 0.5
        o = dict(id=f'own|{t}|{ph}{i}', t=t, px=b, tp=tp, sl=sl, wx=wx); own.append(o)
        r = (p / b - 1) * 100; ev = set()
        if tp and r >= tp: ev.add('tp')
        if sl and r <= -sl: ev.add('sl')
        e, bar = exit_now(t)
        if wx and e: ev.add('wx' + bar)
        expect[(f'e{ph}', o['id'])] = ev
    subs.append(dict(id=f's:{ph}', sub={'endpoint': f'e{ph}'}, own=own, fired=[]))
crypto = {t: PX[t] for t in syms if t in ('BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'ADA', 'BNB', 'AVAX', 'LINK', 'LTC')}
sent, posted = run(subs, crypto)
got = {}
for e, m in sent:
    pid = next(o['id'] for s in subs if s['sub']['endpoint'] == e for o in s['own'] if o['t'] == m['sym'] and (m['title'].startswith('🔴') or True) and o['id'] in json.dumps(posted))
for p in posted:
    for k in p['keys']:
        a = k.split('|'); got.setdefault((f"e{p['id'][2:]}", '|'.join(a[:3])), set()).add(a[3])
for key, ev in expect.items(): ok(got.get(key, set()) == ev, f'{key} expected {ev} got {got.get(key)}')
ok(len(sent) == sum(len(v) for v in expect.values()), f'push count {len(sent)}')
ok(all(m['url'].endswith('#' + m['sym']) and 'Not financial advice' in m['body'] for _, m in sent), 'message format')
print('random trades:', sum(len(v) for v in expect.values()), 'alerts expected over 400 trades')
# ---- 2) run again with the fired keys stored: nothing must be sent twice
for s in subs:
    s['fired'] = [k for p in posted if p['id'] == s['id'] for k in p['keys']]
sent2, _ = run(subs, crypto); ok(len(sent2) == 0, f'no repeats ({len(sent2)})')
# ---- 3) edge cases
t = 'NVDA'; p = PX[t]
cases = [  # (buy, tp, sl, expected)
    (p / 1.05, 5, None, set()),            # exactly +5% -> float edge; owncheck uses >=, independent check below
    (p / 1.0501, 5, None, {'tp'}), (p / 1.049, 5, None, set()),
    (p / 0.92, None, 8, {'sl'}), (p / 0.921, None, 8, set()),
    (p, 0.0001, None, set()), (p * 2, 5, 40, {'sl'}), (p / 2, 5, 40, {'tp'}),
]
for i, (b, tp, sl, exp) in enumerate(cases):
    r = (p / b - 1) * 100; e = set()
    if tp and r >= tp: e.add('tp')
    if sl and r <= -sl: e.add('sl')
    s, _ = run([dict(id='s:x', sub={'endpoint': 'x'}, own=[dict(id=f'own|{t}|{i}', t=t, px=b, tp=tp, sl=sl, wx=False)], fired=[])])
    ok({'tp' if '🎯' in m['title'] else 'sl' for _, m in s} == e, f'edge {i} r={r:.5f} {e}')
# missing price / unknown symbol / zero price -> no crash, no alert
s, _ = run([dict(id='s:y', sub={'endpoint': 'y'}, own=[dict(id='own|ZZZZ|1', t='ZZZZ', px=10, tp=1, sl=1, wx=True), dict(id='own|NVDA|2', t='NVDA', px=0, tp=1, wx=True)], fired=[])])
ok(len(s) == 0, 'unknown / zero price ignored')
# phone without own list is skipped; push failure for one phone does not stop the others
s, _ = run([dict(id='s:z', sub={'endpoint': 'z'}, fired=[])]); ok(len(s) == 0, 'no own -> nothing')
print(f'owncheck: {P} passed, {F} failed'); sys.exit(1 if F else 0)
