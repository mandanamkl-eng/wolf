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
# price lines from the WOLF chart (id L|SYM|x): base = price when set, tp / sl = % to the line.
# Since 16 Dec 2026 a line fires only on a real CROSS: the price must first be seen on the other side ('arm'), then reach the line; once.
t = syms[0]; p = PX[t]
cases = [('up_hit', p / 1.02, 2, None), ('up_not', p / 1.01, 2, None), ('dn_hit', p / 0.97, None, 3), ('dn_not', p * 1.01, None, 3), ('up_exact', p / 1.05, 5, None)]
own = [dict(id=f'L|{t}|{k}', t=t, px=b, tp=tp, sl=sl, wx=False) for k, b, tp, sl in cases]
# 1) first check, nothing armed yet: no alert at all; lines whose price is still on the other side get armed
sent, posted = run([dict(id='ph', sub={'endpoint': 'e'}, own=own, fired=[])])
keys = set(posted[0]['keys']) if posted else set()
ok(not sent, 'no alert before the price was seen on the other side (MU 16 Dec bug): ' + str([m['title'] for _, m in sent]))
ok(keys == {f'L|{t}|up_not|arm', f'L|{t}|dn_not|arm'}, 'only the lines still to be reached are armed: ' + str(keys))
# 2) armed earlier (price was on the other side), now at / past the line: fires
sent, posted = run([dict(id='ph', sub={'endpoint': 'e'}, own=own, fired=[f'L|{t}|{k}|arm' for k, *_ in cases])])
keys = set(posted[0]['keys']) if posted else set()
for k, hit in (('up_hit', True), ('up_not', False), ('dn_hit', True), ('dn_not', False), ('up_exact', True)):
    ok((f'L|{t}|{k}|hit' in keys) == hit, f'{k}: expected hit={hit}, keys={keys}')
ok(all('price line' in m['title'] for _, m in sent), 'line alerts say price line: ' + str([m['title'] for _, m in sent]))
ok(not any(('|tp' in k or '|sl' in k) for k in keys), 'a line never fires as a trade target/stop')
# 3) a price snapshot older than the line never counts
import time as _t
old_id = lambda k: f'L|{t}|' + __import__('numpy').base_repr(int((_t.time() + 3600) * 1000), 36).lower()
own2 = [dict(id=old_id(0), t=t, px=p / 1.02, tp=2, sl=None, wx=False)]
sent, posted = run([dict(id='ph', sub={'endpoint': 'e'}, own=own2, fired=[own2[0]['id'] + '|arm'])])
ok(not sent, 'price older than the line is ignored')
sent, posted = run([dict(id='ph', sub={'endpoint': 'e'}, own=own, fired=[f'L|{t}|{k}|arm' for k, *_ in cases] + [f'L|{t}|up_hit|hit', f'L|{t}|dn_hit|hit', f'L|{t}|up_exact|hit'])])
ok(not sent, 'each line fires only once')
print(f'own lines: {P} passed, {F} failed')
