"""Phone lock for alerts + ntfy rules (security review 3, 19 Dec 2026).
- web push goes only to phones that registered with their WOLF access key (dev id) and still have access
- ntfy: only BUY/SELL, one short line, only to a long random topic or with a token"""
import io, json, os, sys, types, urllib.request
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(here, '..'))
import pushlib
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
sent = []; posts = []; data = []
m = types.ModuleType('pywebpush'); m.webpush = lambda **k: (sent.append(k['subscription_info']['endpoint']), data.append(k['data'])); m.WebPushException = Exception; sys.modules['pywebpush'] = m
subs = [dict(id='s:1', sub={'endpoint': 'active'}, dev='d1'), dict(id='s:2', sub={'endpoint': 'revoked'}, dev='d2'), dict(id='s:3', sub={'endpoint': 'legacy'}), dict(id='s:4', sub={'endpoint': 'legacy-null'}, dev=None)]
def fake(rq, timeout=None):
    u = rq.full_url
    if u.endswith('/subs'): return io.BytesIO(json.dumps({'subs': subs}).encode())
    posts.append((u, rq.data.decode() if rq.data else '', dict(rq.header_items()))); return io.BytesIO(b'ok')
urllib.request.urlopen = fake
for k in ('PUSH_ALLOW_LEGACY', 'PUSH_ALL_KINDS', 'NTFY_TOPIC', 'NTFY_TOKEN', 'NTFY_URL', 'ACTIONS_ID_TOKEN_REQUEST_URL', 'GITHUB_ACTIONS'): os.environ.pop(k, None)
os.environ.update(PUSH_URL='https://x', PUSH_KEY='k', VAPID_PRIV='p')
M = [dict(kind='buy', title='🟢 BUY NVDA · Trend', body='Buy NVDA now ~181.2\n🛑 Stop-loss: 165.5 (-9%) - set it at your broker\n🎯 Take profit: you get a SELL alert\n💰 Amount: about 10%\nX1, not advice.', sym='NVDA', pid='NVDA|4h|x', url='https://mandanamkl-eng.github.io/wolf/trade/#NVDA')]
SELL = [dict(kind='sell', title='🔴 SELL NVDA · Trend', body='Sell NVDA now ~190', sym='NVDA', pid='NVDA|4h|x')]
# both senders (pushlib = models, radar, prices; notify.py = the 4h / 8h / WOLF 90 signals) run through the same cases
_n = open(os.path.join(here, '..', 'notify.py')).read(); nfn = _n[_n.index('def webpush_all'):_n.index('new = []')]
def run(ids, who, msgs=M):
    sent.clear(); data.clear()
    if who == 'pushlib': pushlib.gate_ids = (lambda: ids); pushlib.webpush_all(msgs)
    else: g = {'json': json, 'os': os, 'urllib': urllib, 'gate_ids': lambda: ids}; exec(nfn, g); g['webpush_all'](msgs)
    return sorted(sent)
for who in ('pushlib', 'notify'):
    # 1 the WOLF server lists d1 only
    ok(run({'d1'}, who) == ['active'], who + ': only the phone with access gets the alert: ' + str(sent))
    # 2 server cannot be asked (22 Dec 2026, SEC-06): no BUY content to anyone; for a SELL one neutral line, only to phones that proved access at registration
    ok(run(None, who) == [], who + ': access unknown, BUY: nothing is sent: ' + str(sent))
    ok(run(None, who, SELL) == ['active', 'revoked'] and not any('NVDA' in x or '190' in x for x in data), who + ': access unknown, SELL: neutral line only: ' + str(data))
    # 3 nobody has access
    ok(run(set(), who) == [], who + ': empty list = nobody')
    # 4 the old changeover switch no longer opens the door for registrations without an id
    os.environ['PUSH_ALLOW_LEGACY'] = '1'; ok(run({'d1'}, who) == ['active'], who + ': PUSH_ALLOW_LEGACY has no effect: ' + str(sent)); os.environ.pop('PUSH_ALLOW_LEGACY')
# 5 gate_ids itself: no job identity here = None (and no network call)
import importlib; importlib.reload(pushlib); n = len(posts); ok(pushlib.gate_ids() is None and len(posts) == n, 'no job identity: no question asked')
# ---- ntfy
os.environ['GITHUB_ACTIONS'] = 'true'
ok(not pushlib.ntfy_strong('wolf-trade') and not pushlib.ntfy_strong('mandana') and not pushlib.ntfy_strong('a' * 30) and not pushlib.ntfy_strong('abcdefghijklmnopqrstuvwxyz') and pushlib.ntfy_strong('Zq7mK2vX9pL4wR8tB3nH6cJ1'), 'strong topic rule')
posts.clear(); os.environ['NTFY_TOPIC'] = 'wolf-trade'; pushlib.ntfy_all(M); ok(posts == [], 'guessable topic: nothing is sent')
os.environ['NTFY_TOPIC'] = 'Zq7mK2vX9pL4wR8tB3nH6cJ1'; pushlib.ntfy_all(M + [dict(kind='info', title='game plan', body='x'), dict(kind='news', title='news', body='y')])
ok(len(posts) == 1 and posts[0][0].startswith('https://ntfy.sh/Zq7mK2vX9pL4wR8tB3nH6cJ1?'), 'strong topic: only the BUY is sent: ' + str(len(posts)))
ok(posts[0][1] == 'Buy NVDA ~181.2 · stop 165.5', 'one short line: ' + repr(posts[0][1])); ok('\n' not in posts[0][1] and len(posts[0][1]) <= 120, 'no line break, short')
posts.clear(); os.environ['PUSH_ALL_KINDS'] = '1'; pushlib.ntfy_all([dict(kind='info', title='plan', body='x')]); ok(posts == [], 'ntfy never carries other kinds, even with PUSH_ALL_KINDS'); os.environ.pop('PUSH_ALL_KINDS')
os.environ.update(NTFY_TOPIC='alerts', NTFY_TOKEN='tk_abc', NTFY_URL='https://ntfy.example/'); pushlib.ntfy_all(M)
ok(len(posts) == 1 and posts[0][0].startswith('https://ntfy.example/alerts?') and posts[0][2].get('Authorization') == 'Bearer tk_abc', 'token-locked topic on an own server is allowed')
ok(pushlib.one_line('Sell NVDA now ~190\nWhy: the tested sell signal came\nBought at 181 → result 4.9%', 'sell') == 'Sell NVDA ~190 · result 4.9%', 'sell line: ' + pushlib.one_line('Sell NVDA now ~190\nWhy: x\nBought at 181 → result 4.9%', 'sell'))
os.environ.pop('GITHUB_ACTIONS'); posts.clear(); pushlib.ntfy_all(M); ok(posts == [], 'never from a local run')
print(f'push gate + ntfy: {P} passed, {F} failed'); sys.exit(1 if F else 0)
