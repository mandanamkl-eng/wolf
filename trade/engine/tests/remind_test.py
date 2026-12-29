# -*- coding: utf-8 -*-
"""Sell reminders (owner 28 Dec 2026): each event once, one repeat, only while the exchange is open, never twice with WOLF's own SELL."""
import sys, os, json, io, types, tempfile, datetime as dt, urllib.request, shutil
import time as _t, tempfile as _tf; os.environ['WOLF_ACCESS_FILE'] = os.path.join(_tf.mkdtemp(), 'access.json'); json.dump(dict(at=_t.time(), ids=[]), open(os.environ['WOLF_ACCESS_FILE'], 'w'))   # the phone lock is not this test's subject (push_gate_test.py): the server has just said who has access
ENG = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); sys.path.insert(0, ENG)
import remind as R
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
U = lambda *a: dt.datetime(*a, tzinfo=dt.timezone.utc)
def ent(k, t, at=None, px=100, tp=None, sl=None, wx=False): return dict(id=f"{k}|{t}|{R.b36(at.timestamp() * 1000) if at else '0'}", t=t, px=px, tp=tp, sl=sl, wx=wx)
def walk(own, a, b, price, coin=lambda t: False, step=5, s=None, at=None):
    """Runs the engine's 5-minute round from a to b; returns [(time, title)] and the phone."""
    s = s or dict(own=own, fired=[]); out = []; n = a
    while n <= b:
        if at and n in at: at[n](s)
        for keys, m in R.due(s, n, lambda t: price(t, n), coin):
            s['fired'] += keys
            if m: out.append((n, m['title'], m['body'], m['url']))
        n += dt.timedelta(minutes=step)
    return out, s
flat = lambda v: lambda t, n: v
# 1. target and stop: once, then one repeat after 2 trading hours, then silence (Mon 4 Jan 2027, US open 14:30 UTC)
o, s = walk([ent('S', 'MU', tp=5, sl=8)], U(2027, 1, 4, 9), U(2027, 1, 8, 22), flat(106))
ok([(x[0], x[1]) for x in o] == [(U(2027, 1, 4, 14, 30), '🔔 Sell MU now'), (U(2027, 1, 4, 16, 30), '🔔 Reminder: sell MU')], 'target: at the open, one repeat, silence ' + str([x[:2] for x in o]))
ok(o[0][2].startswith('It reached your price 105.00 (now about 106.00).') and o[0][3].endswith('?rem=S%7CMU%7C0&w=price') and o[1][3].endswith('&w=price'), 'target text and address ' + str(o[0]))
o, s = walk([ent('S', 'MU', tp=5, sl=8)], U(2027, 1, 4, 20), U(2027, 1, 5, 22), flat(91)); ok([x[0] for x in o] == [U(2027, 1, 4, 20), U(2027, 1, 5, 15, 30)] and 'stop price 92.00' in o[0][2], 'stop; the 2 trading hours go on the next day ' + str([x[0] for x in o]))
ok(walk([ent('S', 'MU', tp=5, sl=8)], U(2027, 1, 4, 9), U(2027, 1, 5, 22), flat(103))[0] == [] and walk([ent('S', 'MU', tp=5, sl=8)], U(2027, 1, 2), U(2027, 1, 3, 23), flat(120))[0] == [], 'nothing reached, or a weekend: silent')
# 2. last selling time, without any price
L = U(2027, 1, 5, 21); o, s = walk([ent('S', 'MU', L)], U(2027, 1, 4, 9), U(2027, 1, 7, 22), flat(None))
ok([(x[0], x[1]) for x in o] == [(U(2027, 1, 5, 18), '🔔 Sell MU today'), (U(2027, 1, 5, 20, 50), '🔔 Time to sell MU'), (U(2027, 1, 6, 16, 20), '🔔 Reminder: sell MU')] and 'last day to sell: before 22:00 Oslo time.' in o[0][2] and [x[3][-7:] for x in o] == ['&w=time'] * 3, 'last time at the close, no price needed ' + str(o))
o, s = walk([ent('S', 'MU', U(2027, 1, 1, 21))], U(2026, 12, 30, 9), U(2027, 1, 1, 22), flat(None)); ok([x[0] for x in o] == [U(2026, 12, 31, 18), U(2026, 12, 31, 20, 50)], 'last time on a holiday: before the last close ahead of it ' + str([x[0] for x in o]))
o, s = walk([ent('S', 'MU', U(2027, 1, 5, 15))], U(2027, 1, 4, 14, 30), U(2027, 1, 5, 15), flat(None)); ok([x[1] for x in o] == ['🔔 Sell MU today', '🔔 Time to sell MU'] and o[0][0] == U(2027, 1, 5, 14, 30), "a last time in the morning: 'today' comes that day, not the evening before " + str(o))
o, s = walk([ent('S', 'MU', U(2026, 11, 27, 18))], U(2026, 11, 27, 9), U(2026, 11, 27, 22), flat(None)); ok([x[0] for x in o] == [U(2026, 11, 27, 15), U(2026, 11, 27, 17, 50)], 'early close day ' + str([x[0] for x in o]))
# 3. London and coins
o, s = walk([ent('S', 'SMH.L', tp=5)], U(2026, 12, 28, 6), U(2026, 12, 29, 20), flat(110)); ok([x[0] for x in o] == [U(2026, 12, 29, 8), U(2026, 12, 29, 10)], 'London: closed on 28 Dec 2026, London hours ' + str([x[0] for x in o]))
o, s = walk([ent('S', 'BTC', U(2027, 1, 2, 12), tp=5)], U(2027, 1, 2, 3), U(2027, 1, 3, 12), flat(101), lambda t: True); ok([x[0] for x in o] == [U(2027, 1, 2, 9), U(2027, 1, 2, 11, 50), U(2027, 1, 2, 13, 50)], 'coins: also on Saturday ' + str([x[0] for x in o]))
# 4. "Not now": the app empties the reason, the id stays
def nn(s): s['own'][0]['tp'] = None
o, s = walk([ent('S', 'MU', tp=5, sl=8)], U(2027, 1, 4, 14, 30), U(2027, 1, 5, 21), lambda t, n: 106 if n < U(2027, 1, 5, 15) else 90, at={U(2027, 1, 4, 15): nn})
ok([x[1] for x in o] == ['🔔 Sell MU now', '🔔 Sell MU now', '🔔 Reminder: sell MU'] and 'stop price' in o[1][2] and 'stop price' in o[2][2] and o[1][3].endswith('&w=stop') and o[2][3].endswith('&w=stop'), 'after Not now on the target only the stop can ring ' + str([x[2][:30] for x in o]))
# 5. the question
b = U(2027, 1, 4, 21); o, s = walk([ent('Q', 'MU', b)], U(2027, 1, 4, 20), U(2027, 1, 7), flat(None)); ok([(x[0], x[1]) for x in o] == [(U(2027, 1, 5, 7), '❓ Did you buy MU?')], 'question: 08:00 the next morning, once ' + str(o))
o, s = walk([ent('Q', 'MU', U(2027, 1, 4, 16))], U(2027, 1, 4, 15), U(2027, 1, 6), flat(None)); ok([x[0] for x in o] == [U(2027, 1, 4, 16, 30)], 'question: 30 minutes after the buy time')
ok(walk([ent('Q', 'MU', b), ent('S', 'MU', tp=5)], U(2027, 1, 4, 20), U(2027, 1, 5, 12), flat(None))[0] == [] and walk([ent('Q', 'MU', b)], U(2027, 1, 5, 21, 5), U(2027, 1, 8), flat(None))[0] == [], 'no question when the trade is logged, or a day later')
# 6. with WOLF's own SELL: one message for one event, whichever comes first
sell = dict(kind='sell', sym='MU', pid='MU|m4|x', title='🔴 SELL MU'); near = dict(kind='info', sym='MU', title='⚠️ Near stop · MU', pid='MU|m4|x'); n = U(2027, 1, 4, 15)
s = dict(own=[ent('S', 'MU', tp=5, sl=8, wx=True)], fired=[], pos=['MU|m4|x'])
ok(not R.hold(s, sell, now=n) and not R.hold(s, near, now=n), 'WOLF first: it is sent'); s['fired'] += R.mark(s, sell, n); ok(len(s['fired']) == 1 and '|wolf|' in s['fired'][0], 'and remembered')
o, s = walk(None, n, U(2027, 1, 8, 21), flat(91), s=s); ok([(x[0], x[1]) for x in o] == [(U(2027, 1, 4, 17), '🔔 Reminder: sell MU')], 'then the stop of the same day is not said again, only the one repeat ' + str([x[:2] for x in o]))
s = dict(own=[ent('S', 'MU', tp=5, sl=8, wx=True)], fired=[], pos=['MU|m4|x']); o, s = walk(None, n, n, flat(91), s=s)
ok(len(o) == 1 and R.hold(s, sell, now=n + dt.timedelta(hours=6)) and R.hold(s, near, now=n + dt.timedelta(days=3)) and not R.hold(s, sell, now=n + dt.timedelta(hours=30)), 'reminder first: SELL of that day and near-stop are held back, a SELL a day later is news')
ok(not R.hold(dict(s, pos=['KO|m4|x']), sell, now=n) and not R.hold(s, dict(sell, sym='KO', pid='KO|m4|x'), now=n) and R.mark(dict(s, pos=None), sell, n) == [], 'other phones and other names are untouched')
s = dict(own=[ent('S', 'MU', tp=5, wx=False)], fired=[], pos=['MU|m4|x']); s['fired'] += R.mark(s, sell, n); ok(walk(None, n, U(2027, 1, 6), flat(100), s=s)[0] == [], "Not now on WOLF's SELL (wx off): no repeat")
D = 'KO|dips|2027-02-10'; ks = dict(kind='sell', sym='KO', pid=D, title='🔔 Sell KO now'); s = dict(own=[ent('S', 'KO', U(2027, 1, 8, 21), tp=5, sl=8)], fired=[], pos=[D]); s['fired'] += R.mark(s, ks, n)
o, s = walk(None, n + dt.timedelta(hours=30), U(2027, 1, 8, 21), flat(90), s=s); ok([x[1] for x in o] == ['🔔 Sell KO today', '🔔 Time to sell KO'], "WOLF's SELL went out: the stop stays quiet also days later, the last day still speaks " + str([x[:2] for x in o]))
s = dict(own=[ent('S', 'KO', sl=8), ent('S', 'KO', U(2027, 1, 20, 21), sl=8)], fired=[], pos=[D, 'KO|m4|2027-01-02']); ok(R.mark(s, ks, n) == [] and not R.hold(dict(s, fired=[R.key(s['own'][0], 'sl', n)]), ks, now=n), 'two trades in one name: neither is silenced')
# 7. broken entries never stop the round
bad = [dict(id='S|MU'), dict(id='S|MU|!!', t='MU', px=1), dict(id='S||zzzzzzzzzzzzzzzz', t='MU', px=1), dict(id='L|MU|1', t='MU', px=1), {}]
ok(R.due(dict(own=bad), n, lambda t: 1) == [] and len(R.due(dict(own=bad + [ent('S', 'MU', tp=5)]), n, lambda t: 106)) == 1, 'broken ids are skipped, the good one still rings')
# 8. the whole owncheck.py: the push, the memory, a stock that shares its letters with a coin, a fund that is not in px.json, a failed push
def full(subs, px, coins=None, fund=None, fail=(), now=None):
    sent, posted = [], []; d = tempfile.mkdtemp(); real = dt.datetime.now(dt.timezone.utc); json.dump(dict(at=real.isoformat(), px=px), open(os.path.join(d, 'px.json'), 'w'))
    def wp(**k):
        if k['subscription_info']['endpoint'] in fail: raise Exception('x')
        sent.append((k['subscription_info']['endpoint'], json.loads(k['data'])))
    pw = types.ModuleType('pywebpush'); pw.webpush = wp; sys.modules['pywebpush'] = pw
    import pandas as pd
    yf = types.ModuleType('yfinance'); yf.download = lambda ts, **k: pd.concat({t: pd.DataFrame({'Close': [fund[t]]}, index=[pd.Timestamp(real) - pd.Timedelta(minutes=20)]) for t in ts if t in (fund or {})}, axis=1) if fund else {}; sys.modules['yfinance'] = yf
    def op(rq, *a, **k):
        u = rq.full_url if hasattr(rq, 'full_url') else rq
        if u.endswith('/subs'): return io.BytesIO(json.dumps({'subs': subs}).encode())
        if u.endswith('/fired'): posted.append(json.loads(rq.data)); return io.BytesIO(b'{}')
        if 'binance' in u: return io.BytesIO(json.dumps([{'symbol': k + 'USDT', 'price': str(v)} for k, v in (coins or {}).items()]).encode())
        raise Exception('net')
    o0, R_open = urllib.request.urlopen, R.is_open; urllib.request.urlopen = op; R.is_open = lambda t, n, coin=False: True
    os.environ.update(PUSH_URL='https://x', PUSH_KEY='k', VAPID_PRIV='p', PUSH_ALLOW_LEGACY='1'); a0 = sys.argv; sys.argv = ['x', d]
    try: exec(open(os.path.join(ENG, 'owncheck.py'), encoding='utf-8').read(), {'__name__': 'owncheck', '__file__': os.path.join(ENG, 'owncheck.py')})
    finally: urllib.request.urlopen = o0; R.is_open = R_open; sys.argv = a0
    return sent, posted
ph = lambda i, own, **k: dict(dict(id='s:' + i, sub={'endpoint': i}, own=own, fired=[]), **k)
a, p = full([ph('a', [ent('S', 'MU', tp=5)])], {'MU': 106}); ok([(e, m['title'], m['kind']) for e, m in a] == [('a', '🔔 Sell MU now', 'rem')] and [q['keys'][0].rsplit('|', 1)[0] for q in p] == ['S|MU|0|tp'], 'owncheck sends it once and remembers it ' + str(a) + str(p))
ok(full([ph('a', [ent('S', 'MU', tp=5)], fired=p[0]['keys'])], {'MU': 106})[0] == [], 'the next round is silent')
a, p = full([ph('a', [ent('S', 'T', px=28, tp=5, sl=50), dict(id='own|T|1', t='T', px=28, tp=None, sl=50)])], {'T': 28.0} , {'T': 0.012, 'BTC': 9e4}); ok(a == [], 'AT&T keeps its own price, not the price of the coin T: ' + str(a))
a, p = full([ph('a', [ent('S', 'BTC', px=9e4, tp=5)])], {'BTC': 9e4}, {'BTC': 96000}); ok(len(a) == 1, 'a coin of the list keeps its live price')
a, p = full([ph('a', [ent('S', 'SMH.L', px=50, tp=5)])], {'MU': 1}, fund={'SMH.L': 53.0}); ok(len(a) == 1 and '53.00' in a[0][1]['body'], 'a European fund gets its price from Yahoo ' + str(a))
a, p = full([ph('a', [ent('S', 'MU', tp=5)]), ph('b', [ent('S', 'MU', tp=5)])], {'MU': 106}, fail=('a',)); ok([e for e, _ in a] == ['b'] and [q['id'] for q in p] == ['s:b'], 'a push that failed is not remembered, so it comes again')
# 9. the real sender: SELL of WOLF and the reminder on one phone
import pushlib
def push(subs, msgs):
    sent, posted = [], []; pw = types.ModuleType('pywebpush'); pw.WebPushException = Exception; pw.webpush = lambda **k: sent.append((k['subscription_info']['endpoint'], json.loads(k['data'])['title'])); sys.modules['pywebpush'] = pw
    def op(rq, *a, **k):
        if rq.full_url.endswith('/subs'): return io.BytesIO(json.dumps({'subs': subs}).encode())
        posted.append(json.loads(rq.data)); return io.BytesIO(b'{}')
    o0 = urllib.request.urlopen; urllib.request.urlopen = op
    try: pushlib.webpush_all(msgs)
    finally: urllib.request.urlopen = o0
    return sent, posted
now = dt.datetime.now(dt.timezone.utc); e = ent('S', 'MU', sl=8, wx=True); M = dict(sell, body='x', url='u')
a, p = push([ph('told', [e], pos=['MU|m4|x'], fired=[R.key(e, 'sl', now)]), ph('new', [e], pos=['MU|m4|x']), ph('none', [], pos=['MU|m4|x'])], [M])
ok([x[0] for x in a] == ['new', 'none'] and [(q['id'], '|wolf|' in q['keys'][0]) for q in p] == [('s:new', True)], 'SELL: held back where the reminder was first, remembered where it was sent ' + str(a) + str(p))
# 10. the morning message (Tue 5 Jan 2027, 07:00 UTC = 08:00 Oslo)
MO = dict(id='M|DAILY|0', t='SPY', px=1, tp=None, sl=None, wx=False); AM = U(2027, 1, 5, 7); CH = lambda at='2027-01-04T20:30:00Z', buy=(): dict(at='2027-01-05T06:55:00Z', check=dict(at=at, buy=list(buy))); FEED = CH()
def day(own, now=AM, px=100, feed=FEED, fired=(), coin=lambda t: False): r = R.daily(dict(own=own, fired=list(fired)), now, lambda t: px.get(t) if isinstance(px, dict) else px, feed, coin); return r and (r[1] or dict(title=None, key=r[0]))
T = lambda *a, **k: (day(*a, **k) or {}).get('title')
ok(day([ent('S', 'MU', tp=5)]) is None and day([MO], AM - dt.timedelta(minutes=1)) is None and day([MO], U(2027, 1, 5, 9)) is None and day([MO], U(2027, 1, 1, 7)) is None and day([MO], U(2027, 1, 2, 7)) is None and day([MO], U(2027, 7, 6, 6)) is not None, 'only when asked for, 08:00 to 10:00 Oslo (also in summer), not on a holiday or a Saturday')
a = day([MO, ent('S', 'MU', tp=5, sl=8), ent('S', 'KO', tp=5)]); ok(a['title'] == '☀️ Nothing to do now' and a['body'] == 'WOLF watches MU, KO for you. If that changes today, WOLF tells you.' and a['url'].endswith('?rem=M%7CDAILY%7C0') and day([MO])['body'].startswith('If that'), 'nothing to do ' + str(a))
r = R.daily(dict(own=[MO], fired=[]), AM, lambda t: None, FEED); ok(r[0] == 'M|DAILY|0|2027-01-05|' and day([MO], fired=[r[0]]) is None and day([MO], AM + dt.timedelta(days=1), fired=[r[0]], feed=CH('2027-01-05T20:52:00Z')) is not None, 'once a day')
a = day([MO, ent('S', 'MU', L)]); ok(a['title'] == '🔔 You have something to sell today: MU' and a['body'] == 'The market opens at 15:30 Oslo time. Tap to see why.', 'last day today ' + str(a))
ok(T([MO, ent('S', 'MU', U(2027, 1, 6, 14))]) == '🔔 You have something to sell today: MU' and T([MO, ent('S', 'MU', U(2027, 1, 6, 15))]) == '☀️ Nothing to do now', 'an end before the next open means today, one after it does not')
e = ent('S', 'MU', tp=5, sl=8); h = [R.key(e, 'tp', U(2027, 1, 4, 16))]; ok('sell today: MU' in T([MO, e], fired=h) and T([MO, dict(e, tp=None)], fired=h) == '☀️ Nothing to do now' and 'sell today: MU' in T([MO, e], px=91), 'unanswered sale, after Not now, and a stop reached at the last close')
ok(T([MO], feed=CH(buy=[dict(sym='KO', until='2027-01-05T15:30:00Z')])) == '🛒 There is something to buy' and T([MO], feed=CH(buy=[dict(sym='KO', until='2027-01-04T15:30:00Z')])) == '☀️ Nothing to do now', 'a Buy only while it is open')
C = 'WOLF could not check today'; ok([T([MO], feed=f) for f in (None, {}, dict(at='2027-01-05T06:55:00Z'), dict(at='2027-01-05T06:55:00Z', check=None), CH('2026-12-31T20:55:00Z'), CH(buy=[{}]), CH('2027-01-04T20:55:00'))] == [C] * 7 and T([MO, ent('S', 'MU', tp=5)], px=None) == C and 'sell today' in T([MO, ent('S', 'MU', L)], px=None, feed=None), 'missing or old data is said, a sale that is certain still comes first')
isc = lambda t: t == 'BTC'; e = ent('S', 'BTC', U(2027, 1, 5, 10)); f = [R.key(e, 'soon', AM)]
ok(day([MO, e], fired=f, coin=isc)['title'] is None and 'KO' in T([MO, e, ent('S', 'KO', L)], fired=f, coin=isc) and 'BTC' not in T([MO, e, ent('S', 'KO', L)], fired=f, coin=isc), 'a name that just had its own message is not said twice, and never "nothing to do" beside it')
Q = ent('Q', 'KO', U(2027, 1, 4, 21)); ok(day([MO, Q], fired=[R.key(Q, 'q', AM)])['title'] is None, 'the question came at 08:00: no second message')
e = ent('S', 'BTC', U(2027, 1, 5, 11, 30)); s = dict(own=[MO, e], fired=['M|DAILY|0|2027-01-05|BTC']); o, s = walk(None, U(2027, 1, 5, 7, 5), U(2027, 1, 5, 11, 30), flat(100), isc, s=s); ok([x[1] for x in o] == ['🔔 Time to sell BTC'], 'named in the morning: "sell today" is not said again, "time to sell" is ' + str([x[:2] for x in o]))
ok(T([MO, ent('S', 'SMH.L', U(2026, 12, 28, 16))], U(2026, 12, 28, 7), feed=CH('2026-12-24T17:45:00Z')) == '☀️ Nothing to do now', 'London closed, New York open: nobody can sell it today')
rl, R.morning = R.morning, lambda n: True; R0 = R.daily; seen = []; R.daily = lambda s, n, last, feed, coin: seen.append((last('MU'), feed)) or (('M|DAILY|0|d|', dict(title='x', body='y', kind='rem', url='u')) if R.wants(s) else None)
a, p = full([ph('a', [MO, ent('S', 'MU', tp=50)]), ph('b', [ent('S', 'MU', tp=50)])], {'MU': 100}); R.morning, R.daily = rl, R0
ok([x[0] for x in a] == ['a'] and p == [dict(id='s:a', keys=['M|DAILY|0|d|'])] and seen[0] == (100, None), 'owncheck sends it to the phone that asked and remembers it ' + str(a) + str(p) + str(seen))
# 29 Dec 2026: the WOLF server gives no list of phones at all: only selling and stop messages, the rest waits and is not remembered as said
os.remove(os.environ['WOLF_ACCESS_FILE']); now = dt.datetime.now(dt.timezone.utc); rl, R.morning = R.morning, lambda n: True
L36 = 'L|MU|' + R.b36((now - dt.timedelta(days=1)).timestamp() * 1000)
mine = [MO, ent('S', 'MU', tp=5), dict(id=L36, t='MU', px=100, tp=2, sl=None, wx=False), dict(id='own1', t='KO', px=100, tp=None, sl=8, wx=False)]
a, p = full([ph('a', mine, fired=[L36 + '|arm'])], {'MU': 106, 'KO': 90}); R.morning = rl
ok(sorted(m['title'][:6] for _, m in a) == sorted(['🔔 Sell MU now'[:6], '🛑 KO hit your stop'[:6]]) and not any('DAILY' in k or k == L36 + '|hit' for q in p for k in q['keys']), 'no list: sale and stop only ' + str([m['title'] for _, m in a]) + str(p))
print(f'sell reminders: {P} passed, {F} failed'); sys.exit(1 if F else 0)
