"""Per-phone alert settings (np): levels on/off, every SELL or only mine, quiet delivery. Checked for notify.py and pushlib.py (same routing)."""
import types, sys, json, io, os, random, urllib.request
random.seed(11); P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
here = os.path.dirname(__file__)
srcs = {'notify.py': open(os.path.join(here, '..', 'notify.py')).read(), 'pushlib.py': open(os.path.join(here, '..', 'pushlib.py')).read()}
fns = {'notify.py': srcs['notify.py'][srcs['notify.py'].index('def webpush_all'):srcs['notify.py'].index('new = []')], 'pushlib.py': srcs['pushlib.py'][srcs['pushlib.py'].index('def webpush_all'):]}
trades = [f'{t}|m4|2026-12-0{d}' for t in ('NVDA', 'AAPL', 'TSLA', 'KO', 'PDD') for d in range(1, 7)]
for name, fn in fns.items():
    for rnd in range(6):
        subs = []
        for i in range(40):
            r = random.random(); pos = None if r < 0.15 else random.sample(trades, random.randint(0, 5))
            np = None if random.random() < 0.3 else dict(lv=random.choice([None, ['S', 'A', 'P'], ['S'], ['A', 'P'], [], ['S', 'P']]), allsell=random.random() < 0.3, quiet=random.random() < 0.3)
            subs.append(dict(id=f's:{i}', sub={'endpoint': f'e{i}'}, pos=pos, np=np))
        msgs = []
        for pid in random.sample(trades, 10):
            t = pid.split('|')[0]; kind = random.choice(['buy', 'sell']); lv = random.choice(['S', 'A', 'P', None])
            msgs.append(dict(lv=lv, title=f"{'🟢 BUY' if kind == 'buy' else '🔴 SELL'} {t}", body='x', url='u', sym=t, pid=pid, kind=kind))
        sent = []
        m = types.ModuleType('pywebpush'); m.webpush = lambda **k: sent.append((k['subscription_info']['endpoint'], json.loads(k['data']))); m.WebPushException = Exception; sys.modules['pywebpush'] = m
        urllib.request.urlopen = lambda *a, **k: io.BytesIO(json.dumps({'subs': subs}).encode())
        os.environ.update(PUSH_URL='https://x', PUSH_KEY='k', VAPID_PRIV='p', PUSH_ALLOW_LEGACY='1'); os.environ.pop('PUSH_FAV_ONLY', None)
        g = {'json': json, 'os': os, 'urllib': urllib, 'access': lambda: (None, True), 'no_id': len}; so = sys.stdout; sys.stdout = io.StringIO(); exec(fn, g); g['webpush_all'](msgs); sys.stdout = so
        got = {(e, d['pid'], d['kind']): d for e, d in sent}
        for s in subs:
            np = s['np'] or {}; pos = s['pos']
            for mm in msgs:
                held = pos is not None and mm['pid'] in pos
                muted = mm['lv'] is not None and isinstance(np.get('lv'), list) and mm['lv'] not in np['lv']
                if muted and not held: should = False
                elif mm['kind'] == 'buy': should = True
                else: should = pos is None or held or bool(np.get('allsell'))
                d = got.get((s['sub']['endpoint'], mm['pid'], mm['kind']))
                ok((d is not None) == should, f"{name} r{rnd} {s['id']} {mm['kind']} lv={mm['lv']} held={held} np={np} pos={'old' if pos is None else len(pos)}")
                if d is not None:
                    ok(('SELL your' in d['title']) == (mm['kind'] == 'sell' and held), f'{name} personal title only for the holder')
                    ok(bool(d.get('silent')) == bool(np.get('quiet')), f'{name} quiet flag'); ok('lv' not in d, f'{name} lv not sent to the phone')
# a phone with every level off still gets alerts for its own trade
print(f'notify settings: {P} passed, {F} failed'); sys.exit(1 if F else 0)
