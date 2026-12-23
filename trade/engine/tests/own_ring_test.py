"""owncheck.py, Quiet (23 Dec 2026): the test call ("Ring me once") and what a price call tells the phone.
Made-up prices in a temporary folder; no network. Run: python own_ring_test.py"""
import io, json, os, sys, tempfile, time, types, urllib.request
DD = tempfile.mkdtemp(); NOW = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
json.dump({'at': NOW, 'px': {'NVDA': 126.0}}, open(os.path.join(DD, 'px.json'), 'w'))
def run(subs):
    sent, posted = [], []
    m = types.ModuleType('pywebpush'); m.webpush = lambda **k: sent.append((json.loads(k['data']), k['ttl'])); sys.modules['pywebpush'] = m
    def fake(rq, *a, **k):
        u = rq.full_url if hasattr(rq, 'full_url') else rq
        if u.endswith('/subs'): return io.BytesIO(json.dumps({'subs': subs}).encode())
        if u.endswith('/fired'): posted.append(json.loads(rq.data)); return io.BytesIO(b'{}')
        raise Exception('net')
    urllib.request.urlopen = fake
    sys.modules['pushlib'] = types.SimpleNamespace(gate_ids=lambda: {'d1'})   # the phone lock: this phone is on the WOLF server's list
    os.environ.update(PUSH_URL='https://x', PUSH_KEY='k', VAPID_PRIV='p', PUSH_ALLOW_LEGACY='1'); sys.argv = ['x', DD]
    try: exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'owncheck.py')).read(), {'__name__': 'owncheck', '__file__': os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'owncheck.py')})
    except SystemExit: pass
    return sent, [k for p in posted for k in p['keys']]
P = F = 0
def ok(c, msg):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', msg)
ph = lambda own, fired=(): [dict(id='s:1', dev='d1', sub={'endpoint': 'e'}, own=own, fired=list(fired))]
# the way the app hands them over (WT_LO in index.html): the test call as a line on the made-up name RING, base 1, 0.0001% up
RING = dict(id='R|RING|abc', t='RING', px=1, tp=0.0001, sl=None, wx=False)
def b36(n):
    s = ''
    while n: s = '0123456789abcdefghijklmnopqrstuvwxyz'[n % 36] + s; n //= 36
    return s
LO = dict(id='L|NVDA|' + b36(int((time.time() - 3600) * 1000)),   # a line set an hour before the price
          t='NVDA', px=138.11, tp=None, sl=7.9719, wx=False)
# 1 a test call: one push, no price needed, short life, marked as sent
sent, keys = run(ph([RING]))
ok(len(sent) == 1 and sent[0][0].get('kind') == 'ring' and sent[0][0].get('rid') == 'R|RING|abc' and sent[0][1] == 600, 'one test call, kept 10 minutes: ' + str(sent))
ok(abs(sent[0][0]['sent'] - time.time() * 1000) < 5000 if sent else False, 'it carries the time it was sent')
ok(keys == ['R|RING|abc|ring'], 'marked as sent: ' + str(keys))
ok('NVDA' not in json.dumps(sent) and 'price' not in sent[0][0]['title'].lower(), 'a test call says nothing about prices')
# 2 never twice
sent, keys = run(ph([RING], ['R|RING|abc|ring']))
ok(not sent and not keys, 'the same test call is not sent again: ' + str(sent))
# 3 a price call tells the phone which of its prices it is, and waits a day for a phone that is off
sent, keys = run(ph([LO], [LO['id'] + '|arm']))
m = sent[0][0] if sent else {}
ok(len(sent) == 1 and m.get('kind') == 'line' and m.get('lid') == LO['id'] and m.get('up') is False and m.get('p') == '126.00' and m.get('sym') == 'NVDA', 'price call names its line: ' + str(m))
ok(sent and sent[0][1] == 86400, 'a price call waits a day for a phone that is off: ' + str(sent and sent[0][1]))
ok('reached your price line' in m.get('title', '') and 'Not financial advice' in m.get('body', ''), 'the text an older phone shows is unchanged')
# 4 a test call and a price line together, nothing armed yet: only the test call goes out, the line is armed only if the price is still above it
HI = dict(LO, id=LO['id'][:-1] + 'z', sl=20)
sent, keys = run(ph([RING, HI]))
ok([x[0]['kind'] for x in sent] == ['ring'] and set(keys) == {'R|RING|abc|ring', HI['id'] + '|arm'}, 'test call beside a line: ' + str(keys))
print(f'own_ring_test: {P} passed, {F} failed'); sys.exit(1 if F else 0)
