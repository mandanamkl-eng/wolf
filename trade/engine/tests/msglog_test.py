# -*- coding: utf-8 -*-
"""Record of every message (owner 28 Dec 2026): saved once, right price, right moment after the message, buy and sell paired, nothing about people."""
import sys, os, json, tempfile, datetime as dt
ENG = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); sys.path.insert(0, ENG)
import msglog as M, pushlib
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
U = lambda *a: dt.datetime(*a, tzinfo=dt.timezone.utc).timestamp()
class Fake(M.Candles):
    """Made-up candles: a stock from 09:00 to 24:00 UTC on working days, a coin always. The price is a function of the time."""
    def __init__(self, f): super().__init__(); self.f = f; self.asked = []
    def load(self, need):
        self.asked.append(need); d0 = int(min(need.values()) // 86400 - 4) * 86400
        for g, s in need:
            if g == 'stock': self.put(s, [(t, self.f(s, t), self.f(s, t + 299)) for t in range(d0, d0 + 70 * 86400, 300) if dt.datetime.fromtimestamp(t, M.UTC).weekday() < 5 and t % 86400 >= 9 * 3600])
    def _coin(self, s, startTime=None, endTime=None):
        t = startTime // 1000 if startTime else endTime // 1000; t = (-(-t // 300) if startTime else t // 300) * 300; return [[t * 1000, self.f(s, t), 0, 0, self.f(s, t + 299)]]
def run(alerts, now, f, d=None, src=None):
    d = d or tempfile.mkdtemp(); json.dump(dict(items=alerts[::-1]), open(d + '/alerts.json', 'w')); src = src or Fake(f); M.main(d, src, now); return json.load(open(d + '/' + M.FILE)), d, src
A = lambda at, sym, title, kind='info', url='', **k: dict(at=at, sym=sym, title=title, kind=kind, url=url, body='', **k)
# 1. a jump on Tue 5 Jan 2027, 15:00:20 UTC, New York open: MU rises 1 a hour from 100 at 15:00; the market is flat
T = U(2027, 1, 5, 15); f = lambda s, t: 100 + (t - T) / 3600 if s == 'MU' else 50.0
J = A('2027-01-05T15:00:20Z', 'MU', '🚀 GAP RADAR · MU +8.1% today', url='https://x/?radar=1')
S, d, src = run([J], U(2027, 1, 5, 15, 3), f); r = S['items'][0]; ok((r['rule'], r['way'], r['kind'], r['group'], r['start'], r['after']) == ('jump', 1, 'look', 'stock', None, {}) and src.asked == [], 'saved at once, nothing asked before a candle is finished ' + str(r))
S, d, src = run([J], U(2027, 1, 5, 16, 30), f, d); r = S['items'][0]
ok(len(S['items']) == 1 and abs(r['price'] - 100) < .1 and r['start'] == [f('MU', T + 300), 50.0, 280], 'price before, start = first candle a minute later ' + str(r))
ok(set(r['after']) == {'15m', '1h'} and r['after']['1h'] == [round(100 * (f('MU', T + 3900) / f('MU', T + 300) - 1), 2), 0.0, 0], '15 minutes and 1 hour, the later ones are still open ' + str(r['after']))
S, d, src = run([J], U(2027, 1, 13), f, d); r = S['items'][0]; ok(set(r['after']) == set(M.AFTER) and r['after']['1d'][2] == 0 and r['after']['5d'][2] > 0, '5 days: Sunday goes to the next open ' + str(r['after']))
S, d, src = run([J], U(2027, 1, 14), f, d); ok(src.asked == [] and len(S['items']) == 1, 'finished: nothing asked again')
# 2. closed market: Friday evening, a holiday, an early close
S, _, _ = run([J | dict(at='2027-01-08T22:30:00Z')], U(2027, 1, 11, 16), f); r = S['items'][0]; ok(r['start'][2] == U(2027, 1, 11, 14, 30) - U(2027, 1, 8, 22, 30) and set(r['after']) == {'15m', '1h'}, 'Friday evening starts at the open on Monday ' + str(r))
ok(M.live_at(U(2027, 1, 1, 16), 'stock') == U(2027, 1, 4, 14, 30) and M.live_at(U(2026, 11, 27, 18, 30), 'stock') == U(2026, 11, 30, 14, 30) and M.live_at(U(2027, 7, 6, 6), 'stock') == U(2027, 7, 6, 13, 30) and M.live_at(U(2027, 1, 2, 16), 'coin') == U(2027, 1, 2, 16), 'holiday, early close, summer time, coins at the weekend')
# 3. buy and sell of one trade
B = A('2027-01-05T15:00:20Z', 'MU', '👀 Take a look: MU · Trend 4h', 'buy', 'https://x/?buy=MU%7C4hb%7C2027-01-05%2009%3A30#MU'); E = A('2027-01-06T15:00:20Z', 'MU', '🔴 SELL MU', 'sell', 'https://x/?sell=MU%7C4hb%7C2027-01-05%2009%3A30#MU')
S, _, _ = run([B, E], U(2027, 1, 6, 16), f); b, e = S['items']; ok(b['trade'] == e['trade'] == 'MU|4hb|2027-01-05 09:30' and b['rule'] == '4hb' and abs(b['result']['pct'] - 24) < .1 and b['result']['market_pct'] == 0 and b['result']['at'] == E['at'] and e['way'] == -1, 'result from message to message ' + str(b['result']))
q = [x for x in S['summary'] if x['after'] == 'sold']; ok(len(q) == 1 and q[0]['n'] == 1 and q[0]['right'] == 100 and q[0]['avg_pct'] == round(b['result']['pct'] - .2, 2) and q[0]['enough'] is False, 'summary after costs ' + str(q))
S, _, _ = run([dict(B, pid='etfr|XLP|d1', sym='XLP', url='https://x/?mt=etfr|XLP|d1'), dict(E, pid='tps', url='')], U(2027, 1, 6, 16), f); ok(S['items'][0]['rule'] == 'etfr' and S['items'][0]['result'] is None, 'model id with the rule first; no sell, no result')
# 4. a falling coin; names in ev; messages about no name; other recorders; a split
g = lambda s, t: 100 - (t - T) / 36000 if s == 'ETH' else 200.0
S, _, _ = run([A('2027-01-02T15:00:20Z', None, '⚠️ x', ev=[['ETH', -1, 'yellow2'], ['MU', 1, 'Panic Buy']]), A('2027-01-02T15:00:21Z', None, '☀️ game plan'), J | dict(src='live', at='2027-01-02T15:00:22Z')], U(2027, 1, 3, 16), g)
ok([(r['sym'], r['group'], r['way'], r['rule'], r['cost_pct']) for r in S['items']] == [('ETH', 'coin', -1, 'yellow2', 2.0), ('MU', 'stock', 1, 'Panic Buy', .2)] and '1d' in S['items'][0]['after'] and S['items'][1]['start'] is None, 'coin at the weekend, stock waits ' + str(S['items']))
q = [x for x in S['summary'] if x['after'] == '1d']; ok(q[0]['right'] == 100 and q[0]['avg_pct'] < 0, 'a fall that came is right, without a cost ' + str(q))
sp = lambda s, t: (100.0 if t < U(2027, 1, 6) else 10.0); half = lambda s, t: 10.0   # the candles of before the split come already divided
_, d, _ = run([J], U(2027, 1, 5, 16, 30), lambda s, t: 100.0); S, _, _ = run([J], U(2027, 1, 7), half, d); ok(S['items'][0]['start'][0] == 100.0 and S['items'][0]['after']['1d'][0] == 0.0, 'a split is no loss')
# 5. safety of the file
d = tempfile.mkdtemp(); open(d + '/' + M.FILE, 'w').write('{broken'); json.dump(dict(items=[J]), open(d + '/alerts.json', 'w'))
try: M.main(d, Fake(f), T); x = False
except ValueError: x = True
ok(x and open(d + '/' + M.FILE).read() == '{broken', 'a broken record is never replaced by an empty one')
class Bad(Fake):
    def load(self, need): raise OSError('net')
S, _, _ = run([J], U(2027, 1, 7), f, src=Bad(f)); ok(len(S['items']) == 1 and S['items'][0]['start'] is None, 'no prices: the message is saved all the same')
# 6. from the sender to the record: pid and ev travel through the shared list, the yellow line comes per name
p = tempfile.mkdtemp(); pushlib.log_alerts([dict(title='🟢 BUY XLP · x', body='', kind='buy', sym='XLP', pid='etfr|XLP|d1', url='https://x/?mt=etfr|XLP|d1'), dict(title='y', body='', kind='look', src='yellow')], p + '/alerts.json')
x = json.load(open(p + '/alerts.json'))['items']; ok(x[1]['pid'] == 'etfr|XLP|d1' and [len(M.from_inbox(i)) for i in x] == [0, 1] and set(x[1]) == {'at', 'title', 'body', 'sym', 'kind', 'lv', 'url', 'pid'}, 'log_alerts ' + str(x))
Y = M.turns([dict(sym='MU', way=1, z4=-1.2, zd=.3, grp='ai'), dict(sym='BTC', way=-1, z4=.2, zd=.1, grp=None)], [dict(kind='look', turn='down', sym='ETH', grp='coin', title='🌙↘ ETH'), dict(kind='buy', sym='KO')], '2027-01-05T15:00:20Z', lambda t: t in ('BTC', 'ETH'))
ok([(y['sym'], y['way'], y['rule'], y['to'], y['group']) for y in Y] == [('MU', 1, 'yellow', 'all', 'stock'), ('BTC', -1, 'yellow', 'watchlist', 'coin'), ('ETH', -1, 'cycle', 'all', 'coin')], 'turns ' + str(Y))
M.note(p, Y); M.note(p, Y); ok(len(M.load(p + '/' + M.FILE)['items']) == 3, 'the same turn is saved once')
c = M.coins(); ok(c('BTC') and not c('MU') and not c('T') and not c('STX') and not c('C'), 'AT&T, Seagate and Citigroup are stocks')
# 7. three-week test (29 Dec 2026 to 19 Jan 2027): stop, target, last day and the verdict; the rules are in wolf-info/notification-test/DEFINITION.md
SW = "KO reached this rule's buy point, ~$1,000.5. A look\n🛑 Stop-loss: 1,080.40 (-9%). Sell if\n🎯 When to sell: around 1,240.5 (+4.0%), its average\n⏱ Usually 2 to 10 days. WOLF's own test closes it on Fri 08 Jan at the latest"
ok(M.named(SW, '2026-12-29T15:00:00Z') == dict(stop=1080.4, target=1240.5, last='2027-01-08'), 'the named prices and the day in the next year ' + str(M.named(SW, '2026-12-29T15:00:00Z')))
ok(M.named("T fell to the watched price 5. You decide · target 5.5 · stop 4.6", '2027-01-05') == dict(stop=4.6, target=5.5, last=None) and M.named("🛑 No safety stop: keep it\n🛑 Safety stop: none. In the test it was down 12% to 24%\n🎯 When to sell: when the price has bounced back (+0.9%)", '2027-01-05') == dict(stop=None, target=None, last=None), 'Hermes line; no stop is no stop')
ok(M.named("🛑 Stop-loss: None. Sell\n🎯 When to sell: at 12.5 (+3.0%)", '2027-01-05') == dict(stop=None, target=12.5, last=None), 'a target without a stop')
import m4, datetime
import types as _t
bd = m4.text(dict(kind='buy', src='stocks', t='KO', px=70.0, stop=56.0, tg=73.5, pid='KO|m4|2027-01-04'))[1]; q = M.named(bd, '2027-01-05T00:30:00Z'); ok(q['stop'] == 56 and q['target'] == 73.5 and q['last'], 'the real Swing text ' + str(q))
V = lambda f, now=U(2027, 1, 12), body='🛑 Stop-loss: 90 (-10%)\n🎯 When to sell: at 110 (+10%)\nWOLF closes it on Fri 08 Jan at the latest', more=(), **k: run([dict(B, body=body, **k), *more], now, f)[0]['items'][0]
line = lambda *p: (lambda s, t: 100.0 if s != 'MU' else next((v for a, v in reversed(p) if t >= T + a), 100.0))   # price of MU from so many seconds after 15:00
v = V(line((0, 100), (7200, 111), (9000, 80)))['verdict']; ok(v == dict(v='hit', by='target', at='2027-01-05T17:00:00Z', pct=10.8, market_pct=0.0), 'target first; opened above it ' + str(v))
v = V(line((0, 100), (7200, 85), (9000, 120)))['verdict']; ok((v['v'], v['by'], v['pct']) == ('miss', 'stop', -15.2), 'stop first, at the worse opening price ' + str(v))
v = V(line((0, 100), (7200, 95)))['verdict']; ok((v['v'], v['by'], v['at'], v['pct']) == ('miss', 'last', '2027-01-08T21:00:00Z', -5.2), 'the last day ends it ' + str(v))
v = V(line((0, 100), (7200, 100.1)))['verdict']; ok(v['v'] == 'miss', 'a gain smaller than the costs is no hit ' + str(v))
v = V(line((0, 100), (7200, 95)), U(2027, 1, 6, 20)); ok('verdict' not in v and v['seen'], 'still open ' + str(v))
v = V(line((0, 100), (7200, 103)), more=[E])['verdict']; ok((v['v'], v['by'], v['at'], v['pct']) == ('hit', 'sold', '2027-01-06T15:05:00Z', 2.8), 'WOLF\'s SELL, first price a minute later ' + str(v))
v = V(line((0, 100), (7200, 103), (86400 * 1.2, 80)), body='🛑 No safety stop', more=[E])['verdict']; ok(v['by'] == 'sold', 'what comes after the SELL does not count')
class Wick(Fake):
    def put(self, s, bars): super().put(s, [(*b, *((112.0, 88.0) if s == 'MU' and b[0] == T + 7200 else (max(b[1:3]), min(b[1:3])))) for b in bars])
S, _, _ = run([dict(B, body='🛑 Stop-loss: 90 (-10%)\n🎯 When to sell: at 110 (+10%)')], U(2027, 1, 7), f, src=Wick(line((0, 100)))); v = S['items'][0]['verdict']; ok((v['v'], v['by'], v['pct']) == ('miss', 'stop', -10.2), 'both in one candle: the stop ' + str(v))
night = dict(B, at='2027-01-05T02:00:00Z'); pre = lambda s, t: 80.0 if s == 'MU' and t < U(2027, 1, 5, 14, 30) else 100.0
S, _, _ = run([dict(night, body='🛑 Stop-loss: 90 (-10%)')], U(2027, 1, 7), pre); ok('verdict' not in S['items'][0], 'a price outside New York hours touches nothing')
_, d, _ = run([dict(B, body='🛑 Stop-loss: 90 (-10%)')], U(2027, 1, 5, 16, 30), lambda s, t: 100.0); S, _, _ = run([dict(B, body='🛑 Stop-loss: 90 (-10%)')], U(2027, 1, 7), half, d); ok('verdict' not in S['items'][0], 'a split does not touch the stop')
up = lambda s, t: 100 + (t - T) / 864000 if s == 'MU' else 100.0
S, _, _ = run([J, dict(J, at='2027-01-05T15:00:21Z', title='🚀 GAP RADAR · MU -8.1% today')], U(2027, 1, 13), up); a, b = (r['verdict'] for r in S['items']); ok((a['v'], b['v'], a['by']) == ('hit', 'miss', '1d') and round(b['pct'] - a['pct'], 2) == .2, 'information: the side it named after a day ' + str((a, b)))
S, _, _ = run([dict(J, at='2026-12-28T22:59:59Z'), dict(J, at='2027-01-19T23:00:00Z'), E, A('2027-01-05T15:00:20Z', 'MU', '⚠️ Near stop · MU', url='https://x/?mt=hermes|MU|1')], U(2027, 1, 25), up); ok(not any('verdict' in r for r in S['items']), 'outside the test, a SELL and a message without a side get no verdict')
S, d, _ = run([B], U(2027, 1, 5, 15, 2), f); S, _, _ = run([dict(B, body='🛑 Stop-loss: 90 (-10%)', phones=3)], U(2027, 1, 5, 15, 3), f, d); r = S['items'][0]; ok(len(S['items']) == 1 and r['stop'] == 90 and r['phones'] == 3, 'a message saved before today gets its stop later')
S, _, _ = run([B, dict(B, at='2027-01-05T15:09:20Z')], U(2027, 1, 5, 15, 12), f); ok(len(S['items']) == 1, 'the same message handed in twice counts once')
class Coin(M.Candles):
    def load(self, need): pass
    def _coin(self, s, startTime=None, endTime=None, limit=1):
        a = -(-(startTime // 1000 if startTime is not None else endTime // 1000) // 300) * 300; return [[t * 1000, '100', '101' if t < T + 86400 * 5 else '120', '99', '100'] for t in range(int(a), int(a) + 300 * limit, 300) if endTime is None or t <= endTime / 1000 or limit == 1]
S, _, _ = run([dict(B, sym='BTC', url='https://x/?buy=BTC%7Cm4%7C1', body='🛑 Stop-loss: 90 (-10%)\n🎯 When to sell: at 110 (+10%)')], U(2027, 1, 12), f, src=Coin()); v = S['items'][0]['verdict']; ok((v['by'], v['at'], v['pct']) == ('target', '2027-01-10T15:00:00Z', 8.0), 'a coin is walked over several pages, 2% costs ' + str(v))
p = tempfile.mkdtemp() + '/alerts.json'; ms = [dict(title='🟢 BUY XLP · x', body='b', kind='buy', sym='XLP'), dict(title='🚀 GAP RADAR · MU +9%', body='j', kind='info', sym='MU', url='https://x/?radar=1')]
pushlib.log_alerts(ms, p); pushlib.log_alerts(ms, p); pushlib.reached({'👀 Take a look: XLP · x': 2}, p, jumps={'MU': 0}); x = json.load(open(p))['items']; ok(len(x) == 2 and {i['sym']: i['phones'] for i in x} == {'XLP': 2, 'MU': 0}, 'handed in twice is listed once, with the number of phones ' + str(x))
print(f'message record: {P} passed, {F} failed'); sys.exit(1 if F else 0)
