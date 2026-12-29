"""Outside watch of the server: when it speaks, when it stays silent, one message per outage."""
import datetime as dt, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import uptime as u
T = lambda s: dt.datetime.fromisoformat(s + '+00:00')
OPEN, NIGHT, XMAS, EARLY = T('2026-12-29T17:00:00'), T('2026-12-29T03:00:00'), T('2026-12-25T17:00:00'), T('2026-12-29T14:40:00')
good = {'px.json': 4, 'elc.json': 12}
assert u.faults(True, good, OPEN) == []
assert 'does not answer' in u.faults(False, {}, NIGHT)[0]
assert u.faults(True, {'px.json': 25, 'elc.json': 12}, OPEN) == ['The price file is 25 minutes old (normal: under 20).']
assert len(u.faults(True, {'px.json': None, 'elc.json': 90}, OPEN)) == 2
for t in (NIGHT, XMAS, EARLY, T('2026-12-26T17:00:00')):
    assert u.faults(True, {'px.json': 900, 'elc.json': 900}, t) == [], t
assert not u.market_open(T('2026-12-24T18:30:00')) and u.market_open(T('2026-12-24T17:30:00'))
assert [u.decide(b, o) for b, o in ((['x'], False), (['x'], True), ([], True), ([], False))] == ['open', None, 'close', None]
u.get = lambda url, tries=1: (0, '')
assert u.look() == ['The WOLF server does not answer. Prices, signals and phone access stand still.']
# a normal session of 28 Dec 2026 (times in UTC when each signal table was ready): silent the whole day; one lost round silent, two are told
done = ['14:14:30', '15:07:42', '15:37:51', '16:08:03', '16:36:52', '17:06:50', '17:36:57', '18:06:42', '18:37:11', '19:06:52', '19:36:44', '20:06:51', '20:37:17']
def day(lost=()):
    out, t = [], T('2026-12-28T14:30:00')
    while t < T('2026-12-28T21:10:00'):
        last = max(x for x in (T('2026-12-28T' + d) for d in done if d not in lost) if x <= t)
        out += [t] if u.faults(True, {'px.json': 8, 'elc.json': (t - last).total_seconds() / 60}, t) else []
        t += dt.timedelta(minutes=1)
    return out
assert day() == [] and day(['17:36:57']) == [] and day(['15:07:42']) == []
assert day(['17:36:57', '18:06:42'])[0] == T('2026-12-28T18:12:00')
# a whole outage: told once, quiet after that, 'works again' once
stat, said = [], []
u.time.sleep = lambda n: None
def gh(method, path, data=None):
    if method == 'POST':
        assert path == '/statuses/abc' and len(data['description']) <= 140
        stat.insert(0, dict(context=data['context'], state=data['state']))
    return {'sha': 'abc'} if path.startswith('/commits/') and 'statuses' not in path else [dict(context='other', state='failure')] + stat
u.gh, u.ntfy = gh, said.append
def run():
    try:
        u.main()
        return 0
    except SystemExit as e:
        return e.code
R = []
for f in ([], ['down'], ['down'], ['down'], [], [], ['down']):
    u.look = lambda f=f: f
    R.append(run())
assert R == [0, 1, 0, 0, 0, 0, 1], R
assert said == ['down', 'The WOLF server works again.', 'down'], said
seq = iter([['down'], []])
u.look = lambda: next(seq)
stat.clear()
assert run() == 0 and len(said) == 3   # one wrong look alone (a restart) says nothing
# one run looks every 10 minutes for five hours; a look that takes 3 minutes does not shift the next one; a broken look does not end the run; an outage does
now, seen = [0.0], []
def one(cost=180, bad=None, end=None):
    def f():
        seen.append(now[0]); now[0] += cost
        if len(seen) == bad:
            raise OSError
        if len(seen) == end:
            raise SystemExit(1)
    return f
nap = lambda s: now.__setitem__(0, now[0] + s)
assert u.watch(300, clock=lambda: now[0], sleep=nap, one=one(bad=3)) == 31 and seen == [600.0 * i for i in range(31)]
now[0], seen[:] = 0.0, []
try:
    u.watch(300, clock=lambda: now[0], sleep=nap, one=one(end=2)); assert False
except SystemExit as e:
    assert e.code == 1 and len(seen) == 2
W = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../.github/workflows/uptime.yml')).read()
assert '--watch 300' in W and 'timeout-minutes: 330' in W and 'cancel-in-progress: false' in W and 'uptime.yml/dispatches' in W and '!cancelled()' in W and 'contents: write' not in W
print('uptime: 25 passed, 0 failed')
