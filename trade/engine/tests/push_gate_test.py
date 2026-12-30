"""Phone lock for alerts + ntfy rules (security review 3, 19 Dec 2026).
- web push goes only to phones that registered with their WOLF access key (dev id) and still have access
- ntfy: only BUY/SELL, one short line, only to a long random topic or with a token"""
import io, json, os, sys, tempfile, time, types, urllib.request
KEEP = os.environ['WOLF_ACCESS_FILE'] = os.path.join(tempfile.mkdtemp(), 'access.json')
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(here, '..'))
import pushlib
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
sent = []; posts = []
m = types.ModuleType('pywebpush'); m.webpush = lambda **k: sent.append(k['subscription_info']['endpoint']); m.WebPushException = Exception; sys.modules['pywebpush'] = m
subs = [dict(id='s:1', sub={'endpoint': 'active'}, dev='d1'), dict(id='s:2', sub={'endpoint': 'revoked'}, dev='d2'), dict(id='s:3', sub={'endpoint': 'legacy'}), dict(id='s:4', sub={'endpoint': 'legacy-null'}, dev=None)]
def fake(rq, timeout=None):
    u = rq.full_url
    if u.endswith('/subs'): return io.BytesIO(json.dumps({'subs': subs}).encode())
    posts.append((u, rq.data.decode() if rq.data else '', dict(rq.header_items()))); return io.BytesIO(b'ok')
urllib.request.urlopen = fake
for k in ('PUSH_ALLOW_LEGACY', 'PUSH_ALL_KINDS', 'NTFY_TOPIC', 'NTFY_TOKEN', 'NTFY_URL', 'ACTIONS_ID_TOKEN_REQUEST_URL', 'GITHUB_ACTIONS'): os.environ.pop(k, None)
os.environ.update(PUSH_URL='https://x', PUSH_KEY='k', VAPID_PRIV='p')
M = [dict(kind='buy', title='🟢 BUY NVDA · Trend', body='Buy NVDA now ~181.2\n🛑 Stop-loss: 165.5 (-9%) - set it at your broker\n🎯 Take profit: you get a SELL alert\n💰 Amount: about 10%\nX1, not advice.', sym='NVDA', pid='NVDA|4h|x', url='https://mandanamkl-eng.github.io/wolf/trade/#NVDA')]
def run(ids):
    sent.clear(); pushlib.gate_ids = (lambda: ids); pushlib.webpush_all(M); return sorted(sent)
# 1 the WOLF server lists d1 only
ok(run({'d1'}) == ['active'], 'only the phone with access gets the alert: ' + str(sent))
# 2 server cannot be asked (judge, 29 Dec 2026): its last list counts for 24 hours, then only SELL and STOP of own trades
def age(h): k = json.load(open(KEEP)); k['at'] = time.time() - h * 3600; json.dump(k, open(KEEP, 'w'))
ok(run(None) == ['active'], 'no answer, list of this moment: a phone whose access was taken back stays out: ' + str(sent))
ok(oct(os.stat(KEEP).st_mode)[-3:] == '600', 'the kept list is readable for the job alone')
age(23.9); ok(run(None) == ['active'], 'list of 23.9 hours ago still counts'); age(24.1); ok(run(None) == [], 'list of 24.1 hours ago does not: ' + str(sent))
age(-1); ok(run(None) == [], 'a list from the future does not count'); open(KEEP, 'w').write('{broken'); ok(run(None) == [], 'a broken list does not count'); os.remove(KEEP); ok(run(None) == [], 'no list at all: no buy alert')
T = 'KO|m4|2026-12-28'; U = 'https://mandanamkl-eng.github.io/wolf/trade/?mt=' + T
own = [dict(kind='sell', title='🔴 SELL KO', body='Sell', sym='KO', pid=T), dict(kind='look', title='⚠️ Near stop · KO', body='x', sym='KO', url=U), dict(kind='look', title='🎯 Near target · KO', body='x', sym='KO', url=U), dict(kind='look', info=1, title='📈 Turn', body='x', sym='KO'), dict(kind='sell', title='🔴 SELL PEP', body='Sell', sym='PEP', pid='PEP|m4|x')]
def only(ids, env=None):
    old, olds = M[:], subs[:]; M[:] = own; subs[:] = [dict(id='a', dev='d1', sub={'endpoint': 'holder'}, pos=[T], np={'turn': True, 'allsell': True}), dict(id='b', dev='d2', sub={'endpoint': 'other'}, pos=[], np={'turn': True, 'allsell': True}), dict(id='c', dev='d3', sub={'endpoint': 'old app'}, np={'turn': True}), dict(id='d', sub={'endpoint': 'no id'}, pos=[T], np={'turn': True})]
    try: return run(ids)
    finally: M[:] = old; subs[:] = olds
ok(only(None) == ['holder', 'holder'], 'no list: SELL and stop warning of the own trade only: ' + str(sent))
os.environ['PUSH_ALLOW_LEGACY'] = '1'; ok(only(None) == ['holder', 'holder', 'no id', 'no id'], 'no list, registration without an id: the same two, nothing else: ' + str(sent)); os.environ.pop('PUSH_ALLOW_LEGACY')
import contextlib; out = io.StringIO()
with contextlib.redirect_stdout(out): run({'d1'})
ok('phones registered without an id: 2 of 4' in out.getvalue() and 'd1' not in out.getvalue() and 'legacy' not in out.getvalue(), 'the log counts them and names nobody'); os.remove(KEEP)
# 30 Dec 2026: KO bought by WOLF Swing, Trend 4h sells KO: the message goes to the phone that bought by Trend 4h, not to the one whose own rule still holds (its page and Home say Hold)
def sells(np_=None):
    old, olds = M[:], subs[:]; M[:] = [dict(kind='sell', title='🔴 SELL KO', body='Sell', sym='KO', pid='KO|4hb|2026-12-15 09:30')]
    subs[:] = [dict(id='a', dev='d1', sub={'endpoint': 'swing'}, pos=['KO|m4|2026-12-14'], np=dict(turn=True, **(np_ or {}))), dict(id='b', dev='d1', sub={'endpoint': 'trend'}, pos=['KO|4hb|2026-12-15 09:30'], np={'turn': True})]
    try: return run({'d1'})
    finally: M[:] = old; subs[:] = olds
ok(sells() == ['trend'], 'SELL by another rule does not reach the holder of WOLF Swing: ' + str(sent)); ok(sells({'allsell': True}) == ['swing', 'trend'], 'unless that phone asked for every SELL: ' + str(sent)); os.path.exists(KEEP) and os.remove(KEEP)
# 30 Dec 2026: such a phone holds KO by another rule, and the app says Keep: the message says whose sale it is, never only "Sell now"
import re, subprocess
def shown(pid, pos, sym='KO'):
    got = []; keep = m.webpush; m.webpush = lambda **k: got.append(json.loads(k['data'])); old = M[:]; olds = subs[:]
    M[:] = [dict(kind='sell', title=f'🔴 SELL {sym} · Trend 4h', body='Sell now ~62\nWhy: x\nResult about 3%', sym=sym, pid=pid, url='x')]; subs[:] = [dict(id='s:9', sub={'endpoint': 'x'}, dev='d1', pos=pos, np={'allsell': True})]
    try: pushlib.gate_ids = lambda: {'d1'}; pushlib.webpush_all(M); d = got[0]
    finally: m.webpush = keep; M[:] = old; subs[:] = olds
    sw = open(os.path.join(here, '..', '..', 'sw.js')).read(); fn = sw[sw.index('function oneLine('):sw.index("self.addEventListener('push'")]
    return d['title'], subprocess.run(['node', '-e', fn + 'const d=JSON.parse(process.argv[1]);process.stdout.write(oneLine(d.body,d.kind))', json.dumps(d)], capture_output=True, text=True).stdout
a, b, c, d = shown('KO|4hb|x', ['KO|m4|y']), shown('KO|4hb|x', ['KO|4hb|x', 'KO|m4|y']), shown('KO|4hb|x', ['PFE|m4|y']), shown('BTC|8h|x', ['BTC|m4|y'], 'BTC')
ok(a[1].startswith('Not your trade: you hold KO by WOLF Swing') and 'Sell now' not in a[1] and '…' not in a[1], 'held by another rule: the phone says so, uncut: ' + str(a)); ok(b[1].startswith('Sell now') and 'SELL your KO' in b[0], 'own trade: Sell now: ' + str(b))
ok(c[1].startswith('Sell now'), 'name not held: as before: ' + str(c)); ok('WOLF Crypto' in d[1], 'coin: ' + str(d))
os.path.exists(KEEP) and os.remove(KEEP)
# 3 nobody has access
ok(run(set()) == [], 'empty list = nobody')
# 4 changeover switch lets old registrations through, but never a phone whose access was taken back
os.environ['PUSH_ALLOW_LEGACY'] = '1'; ok(run({'d1'}) == ['active', 'legacy', 'legacy-null'], 'PUSH_ALLOW_LEGACY=1: ' + str(sent)); os.environ.pop('PUSH_ALLOW_LEGACY')
# 5 gate_ids itself: no job identity here = None (and no network call)
import importlib; importlib.reload(pushlib); n = len(posts); ok(pushlib.gate_ids() is None and len(posts) == n, 'no job identity: no question asked')
# 6 every job that sends to phones treats phones without an id the same (30 Dec 2026: a merge dropped the line from five of six jobs; 4 of 7 phones would have gone silent)
W = os.path.join(here, '..', '..', '..', '.github', 'workflows'); jobs = {}
for f in sorted(os.listdir(W)):
    t = open(os.path.join(W, f)).read(); n = len(re.findall(r'^ *VAPID_PRIV:', t, re.M))   # the key to send; a job that only lists phones has none
    if n: jobs[f] = (n, sorted(re.findall(r'^ *PUSH_ALLOW_LEGACY: *(\S.*?\}\}")', t, re.M)))
ok(len(jobs) >= 6 and all(len(l) == n for n, l in jobs.values()) and len({x for _, l in jobs.values() for x in l}) == 1 or not any(l for _, l in jobs.values()), 'all jobs with alerts carry the same PUSH_ALLOW_LEGACY: ' + str(jobs))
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
