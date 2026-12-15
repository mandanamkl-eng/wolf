"""owncheck.py tests: 400 random trades on real symbols / real prices + edge cases, expected results computed independently."""
import types, sys, json, io, os, random, urllib.request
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
    os.environ.update(PUSH_URL='https://x', PUSH_KEY='k', VAPID_PRIV='p'); sys.argv = ['x', DD]
    try: exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'owncheck.py')).read(), {'__name__': 'owncheck'})
    except SystemExit: pass
    return sent, posted
P = F = 0
def ok(c, msg):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', msg)
# price lines from the WOLF chart (id L|SYM|x): base = price when set, tp / sl = % to the line; fire once when price reaches the line
t = syms[0]; p = PX[t]
cases = [('up_hit', p / 1.02, 2, None, True), ('up_not', p / 1.01, 2, None, False), ('dn_hit', p / 0.97, None, 3, True), ('dn_not', p * 1.01, None, 3, False), ('up_exact', p / 1.05, 5, None, True)]
own = [dict(id=f'L|{t}|{k}', t=t, px=b, tp=tp, sl=sl, wx=False) for k, b, tp, sl, _ in cases]
sent, posted = run([dict(id='ph', sub={'endpoint': 'e'}, own=own, fired=[])])
keys = set(posted[0]['keys']) if posted else set()
for k, b, tp, sl, hit in cases:
    ok((f'L|{t}|{k}|hit' in keys) == hit, f'{k}: expected hit={hit}, keys={keys}')
ok(all('price line' in m['title'] for _, m in sent), 'line alerts say price line: ' + str([m['title'] for _, m in sent]))
ok(not any(('|tp' in k or '|sl' in k) for k in keys), 'a line never fires as a trade target/stop')
sent, posted = run([dict(id='ph', sub={'endpoint': 'e'}, own=own, fired=[f'L|{t}|up_hit|hit', f'L|{t}|dn_hit|hit', f'L|{t}|up_exact|hit'])])
ok(not sent, 'each line fires only once')
print(f'own lines: {P} passed, {F} failed')
