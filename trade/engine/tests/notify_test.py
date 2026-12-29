"""notify.py routing: BUY to every phone; SELL only to phones that marked that trade (old app without a list = every SELL)."""
import types, sys, json, io, os, random, urllib.request
random.seed(3); src = open(os.path.join(os.path.dirname(__file__), '..', 'notify.py')).read()
fn = src[src.index('def webpush_all'):src.index('new = []')]
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
trades = [f'{t}|4hb|2026-12-0{d} 09:30' for t in ('NVDA', 'AAPL', 'TSLA', 'KO', 'PDD') for d in range(1, 9)] + ['QQQ|tps', 'SPY|tps']
for rnd in range(10):
    subs = []
    for i in range(50):
        r = random.random()
        pos = None if r < 0.2 else random.sample(trades, random.randint(0, 6))
        subs.append(dict(id=f's:{i}', sub={'endpoint': f'e{i}'}, pos=pos))
    msgs = []
    for pid in random.sample(trades, 8):
        t = pid.split('|')[0]; kind = random.choice(['buy', 'sell'])
        msgs.append(dict(title=f"{'🟢 BUY' if kind == 'buy' else '🔴 SELL'} {t} · swing", body='x', url='u', sym=t, pid=pid, kind=kind))
    sent = []
    m = types.ModuleType('pywebpush'); m.webpush = lambda **k: sent.append((k['subscription_info']['endpoint'], json.loads(k['data']))); m.WebPushException = Exception; sys.modules['pywebpush'] = m
    urllib.request.urlopen = lambda *a, **k: io.BytesIO(json.dumps({'subs': subs}).encode())
    os.environ.update(PUSH_URL='https://x', PUSH_KEY='k', VAPID_PRIV='p', PUSH_ALLOW_LEGACY='1')   # these registrations have no phone id (old app); the phone-lock rule has its own test (push_gate_test.py); os.environ.pop('PUSH_FAV_ONLY', None)
    g = {'json': json, 'os': os, 'urllib': urllib, 'access': lambda: (None, True), 'no_id': len}; exec(fn, g); g['webpush_all'](msgs)
    got = {(e, d['pid'], d['kind']) for e, d in sent}
    for s in subs:
        for mm in msgs:
            should = mm['kind'] == 'buy' or s['pos'] is None or mm['pid'] in s['pos']
            ok(((s['sub']['endpoint'], mm['pid'], mm['kind']) in got) == should, f"round {rnd} {s['id']} {mm['kind']} {mm['pid']} pos={s['pos']}")
    for e, d in sent:
        s = next(x for x in subs if x['sub']['endpoint'] == e)
        if d['kind'] == 'sell': ok(('SELL your' in d['title']) == (s['pos'] is not None), 'title personal only for holders')
print(f'notify routing: {P} passed, {F} failed'); sys.exit(1 if F else 0)
