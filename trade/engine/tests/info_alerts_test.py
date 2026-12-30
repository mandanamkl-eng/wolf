# -*- coding: utf-8 -*-
"""Info alerts on the phone (owner 28 Dec 2026): the yellow line on 4h with daily, jumps joined, rare rules, near stop / target, and 'take a look' for every buy alert.
Offline, invented candles, nothing is sent. Run from the engine folder: python tests/info_alerts_test.py"""
import os, sys, json, types, io, time, datetime as dt, urllib.request, re
import numpy as np, pandas as pd
ENG = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); sys.path.insert(0, ENG)
import turnalarm as T, pushlib, rarepush, gapradar as G, fm
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
# 1. the line itself: same way and sigma as the chart's formula (elcaro.vol_of, 100-candle sigma), finished candles only
import elcaro as E
r = np.random.default_rng(2); bad = 0
for i in range(60):
    c = pd.Series(100 * np.exp(np.cumsum(r.normal(0, .02, 900))), index=pd.date_range('2026-06-01', periods=900, freq='4h', tz='UTC')); y = T.yellow(c.values)
    v = E.vol_of(c); z = (v / v.rolling(100).std(ddof=0)).values; v = v.values
    bad += not (y['s'] == (1 if v[-1] > v[-2] else -1) and y['p'] == (1 if v[-2] > v[-3] else -1) and abs(y['z'] - z[-1]) < .011 and abs(y['z0'] - z[-2]) < .011)
ok(bad == 0, f'way and sigma equal the chart line: {bad} differ')
now = c.index[-1] + pd.Timedelta(hours=1); a = T.turn(pd.DataFrame({'Close': c}), '4h', True, now=now); c2 = c.copy(); c2.iloc[-1] *= 1.4
ok(a['y'] and a == T.turn(pd.DataFrame({'Close': c2}), '4h', True, now=now), 'the running candle changes nothing')
# 2. when it rings
N0 = '2026-12-23T21:10:00Z'
def it(s4, p4, z4, z04, sd, pd_, zd, z0d, end4='2026-12-23T21:00:00Z', at4='2026-12-23 17:00', endd='2026-12-23T21:00:00Z', atd='2026-12-23 05:00', **k):
    f = lambda s, p, z, z0, at, end: {'turn': dict(s=0, prev=0, at=at, end=end, y=dict(s=s, p=p, z=z, z0=z0))}
    return dict(tf={'4h': f(s4, p4, z4, z04, at4, end4), '1d': f(sd, pd_, zd, z0d, atd, endd)}, **k)
go = lambda I, sent=(), now=N0: T.yellow_turns(I, list(sent), now=now)
x = go({'MU': it(1, -1, -.9, -1.4, 1, 1, .3, .1)}); ok(len(x) == 1 and x[0][1]['way'] == 1 and x[0][1]['new'] == ['4h'] and x[0][1]['grp'] == 'ai', '4h turned up, daily rising: rings')
ok(go({'MU': it(1, -1, -.9, -1.4, 1, 1, .3, .1)}, x[0][0]) == [], 'once per turn')
ok(go({'MU': it(1, -1, -.9, -1.4, -1, -1, .3, .5)}) == [], 'daily falls: silent')
ok(go({'MU': it(1, 1, -.5, -.9, 1, 1, .3, .1)}) == [], 'both rising for longer: silent')
b = go({'MU': it(1, -1, -.9, -1.4, 1, -1, -1.0, -1.2)}); ok(len(b) == 1 and b[0][1]['new'] == ['4h', '1d'] and len(b[0][0]) == 2, 'both turned: one entry')
ok(go({'MU': it(1, 1, -.5, -.9, 1, -1, -1.0, -1.2, at4='2026-12-24 09:00', end4='2026-12-24T13:00:00Z')}, b[0][0], '2026-12-24T01:00:00Z') == [], 'the same daily turn does not ring again on the next 4h candle')
ok(go({'MU': it(1, -1, -.9, -1.4, 1, 1, .3, .1)}, now='2026-12-28T07:00:00Z') == [], 'a turn from before a holiday is not sent days later')
s = go({'MU': it(1, -1, .2, -.1, 1, 1, .3, .1)}); ok(s[0][1]['grp'] is None and s[0][1]['far'] is False, 'a turn near the middle: only for the own watchlist')
ok(go({'BTC': it(-1, 1, 1.0, 1.3, -1, -1, .3, .4, sym='BTC-USD', inst='crypto')})[0][1]['grp'] == 'coin' and go({'KO': it(1, -1, -.9, -1.4, 1, 1, .3, .1)}) == [] and go({'NVDA': it(-1, 1, 1.0, 1.3, -1, -1, .3, .4)})[0][1]['way'] == -1, 'coins and AI stocks, up and down; other stocks never')
# 3. the text
first = lambda b: (re.match(r'^.{12,}?[.!?](?=\s|$)', b.split('\n')[0]) or [b.split('\n')[0]])[0]   # what sw.js shows on the phone
m = T.yellow_message([dict(x[0][1], mine=True)])
ok(m['title'] == '🌙↗ MU: turned up from low' and x[0][1]['kind'] == 'low4' and first(m['body']) == 'Momentum just turned up on 4-hour, daily was already rising.' and '4h −0.9σ, Daily +0.3σ' in m['body'], 'one name: ' + m['title'] + ' | ' + first(m['body']))
L = [dict(sym=n, way=w, z4=z, zd=.2, new=['4h'], grp='ai', far=True, mine=n == 'MU') for n, w, z in (('NVDA', 1, -1.2), ('BTC', -1, 1.4), ('MU', 1, -.4), ('AMD', 1, -1.1), ('ETH', -1, 1.0))]
j = T.yellow_message(L); ok(j['title'] == '🌙 5 names turned: 3 up, 2 down' and first(j['body']) == 'MU ↗, BTC ↘, NVDA ↗ +2 more: Momentum on 4-hour and daily.' and all(q['sym'] in j['body'] for q in L) and len(first(j['body'])) <= 90, 'many names in one message, own first: ' + j['title'])
ok(all('Information, not a' in q['body'] and 'You decide' in q['body'] and not re.search(r'\bBUY\b|\bSELL\b|Buy now', q['title'] + q['body']) for q in (m, j)), 'information, never an order')
long = [dict(q, sym='GOOGL', kind=k, way=w_) for q in L[:1] for k in ('low4', None) for w_ in (1, -1) if not (k and w_ < 0)]; many = T.yellow_message([dict(L[0], sym='GOOGL', kind='low4', way=1 if i % 2 else -1) for i in range(24)])
ok(all(len(T.yellow_message([q])['title']) <= 34 for q in long) and len(many['title']) <= 34 and len(first(many['body'])) <= 90, 'titles fit an iPhone (34 characters), first line 90 | ' + ' | '.join([T.yellow_message([q])['title'] for q in long] + [many['title'], first(many['body'])]))
mix = T.yellow_message([dict(L[0], sym=a, kind='low4', way=b) for a, b in (('MU', 1), ('MSFT', -1), ('NVDA', 1))]); ok('(2 from low)' in first(mix['body']) and 'MSFT ↘:' in mix['body'], 'a name that went down is never counted or named as from low | ' + mix['body'])
up_ = lambda s_: dict(s=s_, prev=-s_, at='x', y=dict(s=s_)); cy = [q for s_ in (1, -1) for _, q in T.msgs({'GOOGL': dict(tf={'4h': dict(turn=up_(s_)), '1d': dict(turn=up_(s_))})}, {})]
ok([q['title'] for q in cy] == ['🌙↗ GOOGL: Cycle and Momentum up', '🌙↘ GOOGL: Cycle and Momentum down'] and all(len(q['title']) <= 34 for q in cy), 'Cycle and Momentum: the title fits too | ' + str([q['title'] for q in cy]))
# 3b. from low (owner 29 Dec 2026): 4h up from low with daily rising is its own kind; 1h up from low only when 4h and daily already rise
def h1(I, s=1, p=-1, z=-.9, z0=-1.3, at='2026-12-23 20:00', end='2026-12-23T21:00:00Z'): I['tf']['1h'] = {'turn': dict(at=at, end=end, y=dict(s=s, p=p, z=z, z0=z0))}; return I
up = lambda: it(1, 1, -.5, -.9, 1, 1, .3, .1)
y = go({'MU': h1(up())}); ok(len(y) == 1 and y[0][1]['kind'] == 'low1' and y[0][1]['new'] == ['1h'] and y[0][1]['z1'] == -.9 and y[0][1]['grp'] == 'ai', '1h up from low, 4h and daily rising: rings ' + str(y))
ok(go({'MU': h1(up())}, y[0][0]) == [], '1h: once per turn')
ok(all(go({'MU': v}) == [] for v in (h1(up(), z0=-.9), h1(up(), s=-1, p=1, z0=1.4), h1(up(), p=1), h1(it(1, 1, -.5, -.9, -1, -1, .3, .5)), h1(it(-1, -1, .5, .9, 1, 1, .3, .1)), h1(it(-1, -1, .5, .9, -1, -1, .3, .5), s=-1, p=1, z0=1.4))) and go({'KO': h1(up())}) == [], '1h: silent near the middle, downwards, without 4h or daily, and for other stocks')
ok(go({'MU': h1(up(), at='2026-12-23 17:00', end='2026-12-23T18:00:00Z')}) == [], '1h: a candle that closed three hours ago is no news')
w = go({'MU': h1(it(1, -1, -.9, -1.4, 1, 1, .3, .1))}); ok(len(w) == 1 and w[0][1]['kind'] == 'low4' and 'MU|vol|1h|2026-12-23 20:00' in w[0][0], '4h and 1h turned together: one entry, the 4h one, and 1h does not follow')
ok(go({'MU': it(1, -1, -.5, -.8, 1, -1, -1.0, -1.2)})[0][1]['kind'] == 'yellow' and go({'NVDA': it(-1, 1, 1.0, 1.3, -1, -1, .3, .4)})[0][1]['kind'] == 'yellow', 'other turns stay the general kind')
q = T.yellow_message([y[0][1]]); ok(q['title'] == '🌙↗ MU: turned up from low' and first(q['body']) == 'Momentum just turned up on 1-hour, 4-hour and daily were already rising.' and len(first(q['body'])) <= 90 and 'not a buy signal' in q['body'], '1h text ' + str(q))
q = T.yellow_message([dict(L[0], sym='AMD'), dict(y[0][1]), dict(w[0][1], sym='NVDA')]); ok(q['title'] == '🌙 3 names turned up' and first(q['body']) == 'NVDA ↗, MU ↗, AMD ↗: Momentum on 4-hour and daily (2 from low).' and 'MU ↗ from low: 1h −0.9σ, 4h' in q['body'], 'joined: from low first ' + str(q))
import msglog
ok([(r['rule'], r['way'], r['phones']) for r in msglog.turns([dict(y[0][1], phones=2), dict(w[0][1], phones=0)], [], '2026-12-29T15:00:00Z', lambda t: False)] == [('low1', 1, 2), ('low4', 1, 0)], 'each its own kind in the record')
c1 = pd.DataFrame({'Close': c.values}, index=pd.date_range('2026-06-01', periods=900, freq='1h', tz='America/New_York')); a = T.turn(c1, '1h', False, now=c1.index[-1] + pd.Timedelta(minutes=30)); ok('s' not in a and a['end'] == c1.index[-1].tz_convert('UTC').strftime('%Y-%m-%dT%H:%M:%SZ') and a['y'], '1h: finished candles, only the yellow line ' + str(a))
ok(not any('σ' in t['title'] + first(t['body']) or 'sigma' in t['title'] + first(t['body']) for t in (m, j, q, T.yellow_message([w[0][1]]), T.yellow_message([b[0][1]]), T.yellow_message([s[0][1]]))), 'no sigma on a locked phone')
# 4. who gets it
got = []; pw = types.ModuleType('pywebpush'); pw.WebPushException = Exception
pw.webpush = lambda subscription_info, data, **k: got.append((subscription_info['endpoint'], json.loads(data))); sys.modules['pywebpush'] = pw
subs = [dict(id='a', dev='a', sub={'endpoint': 'on'}, pos=['etfr|XLP|d1'], fav=['KO', 'NVDA'], np={'turn': True}), dict(id='b', dev='b', sub={'endpoint': 'off'}, pos=[], fav=['MU'], np={}), dict(id='c', dev='c', sub={'endpoint': 'old'}, pos=None, fav=[], np=None)]
class R(io.BytesIO):
    def __enter__(self): return self
    def __exit__(self, *a): pass
urllib.request.urlopen = lambda rq, timeout=0: R(json.dumps({'subs': subs}).encode())
os.environ.update(PUSH_URL='https://x', PUSH_KEY='k', VAPID_PRIV='p'); os.environ.pop('PUSH_ALL_KINDS', None); os.environ.pop('PUSH_FAV_ONLY', None)
src = open(os.path.join(ENG, 'notify.py'), encoding='utf-8').read(); fn = src[src.index('def webpush_all'):src.index('\nnew = []')]
Y = [e for _, e in go({'MU': it(1, -1, -.9, -1.4, 1, 1, .3, .1), 'AMD': it(1, -1, -.9, -1.4, 1, 1, .3, .1), 'KO': it(1, -1, -.9, -1.4, 1, 1, .3, .1), 'NVDA': it(1, -1, .1, -.1, 1, 1, .3, .1), 'ORCL': it(1, -1, .1, -.1, 1, 1, .3, .1)})]
g = {'os': os, 'json': json, 'urllib': urllib, 'sys': sys, 'access': lambda: ({'a', 'b', 'c'}, True), 'no_id': len, 'own_only': pushlib.own_only, 'YELLOW': Y}; exec(fn, g); g['webpush_all']([])
ok([e for e, _ in got] == ['on'] and all(n in got[0][1]['body'] for n in ('MU', 'AMD', 'NVDA')) and not any(n in got[0][1]['body'] for n in ('KO', 'ORCL')), 'one message, only on the phone with the switch on; KO is on the watchlist but no AI stock, ORCL turned near the middle: ' + str([e for e, _ in got]))
pushlib.access = lambda: ({'a', 'b', 'c'}, True); pushlib.ntfy_all = lambda m: None; APP = 'https://mandanamkl-eng.github.io/wolf/trade/'
def send(m): got.clear(); pushlib.webpush_all([m]); return [e for e, _ in got]
ok(send(dict(kind='info', title='⚠️ Near stop · XLP · R', body='b', sym='XLP', url=APP + '?mt=etfr|XLP|d1')) == ['on'], 'near stop: the phone that logged the trade')
ok(send(dict(kind='info', title='⚠️ Near stop · XLV · R', body='b', sym='XLV', url=APP + '?mt=etfr|XLV|d1')) == [], 'near stop of a trade nobody logged: silent')
ok(send(dict(kind='info', title='🪽 Hermes setup · NVDA', body='b', sym='NVDA', url=APP)) == ['on'], 'Hermes setup: info phones')
ok(all(send(dict(kind='info', title=t, body='b', url=APP)) == [] for t in ('☀️ WOLF game plan · Mon', '⏰ WOLF trade time in 30 min', '📒 WOLF weekly review', '📊 Your WOLF week', '🚀 GAP RADAR · X +9% today')) and send(dict(kind='news', title='n', body='b')) == [], 'plans, reminders, news and single jumps stay in the inbox')
ok(send(dict(kind='info', info=1, title='x', body='b', url=APP)) == ['on'] and pushlib.PHONE_KINDS == ('buy', 'sell'), 'marked information goes to info phones only')
# 5. no order on the phone
for t, b, w in (('🟢 BUY XLP · ETF RSI Pullback ✅', 'Buy XLP now ~88.23\n🛑 Stop-loss: 81.17', 'XLP'), ('🟢 BUY NOW · NVDA · Hermes', 'Buy now ~181.2 · target 183 · stop 154', 'NVDA'), ('🧪 BUY ETH · Washout (experimental)', 'Buy ETH now ~3,120.5\n🛑 No fixed stop', 'ETH')):
    n = send(dict(kind='buy', title=t, body=b, sym=w, pid='p', url=APP)); q = got[0][1]
    ok(n == ['on', 'off', 'old'] and q['title'].startswith(f'👀 Take a look: {w} · ') and q['body'].startswith(f"{w} reached this rule's buy point, ~") and 'A look, not a buy call. You decide' in q['body'] and 'BUY' not in q['title'] and q['kind'] == 'buy' and q['pid'] == 'p', 'take a look: ' + q['title'] + ' | ' + q['body'][:90])
s0 = dict(kind='sell', title='🔴 SELL NOW · XLV · R', body='Sell now.'); ok(pushlib.look(s0) is s0, 'SELL unchanged')
# 6. jumps and rare rules
js = [dict(t=t, g=v, ai=a) for t, v, a in (('GLXY', 8.1, False), ('APLD', 12.4, True), ('CIFR', 16.2, False), ('DKNG', 8.2, False), ('PWR', 8.4, True))]
m = G.joined(js); ok(m['title'] == '🚀 5 stocks jumped 8% or more' and first(m['body']) == 'CIFR +16.2%, APLD (AI) +12.4%, PWR (AI) +8.4%, DKNG +8.2% and 1 more.' and m['info'] == 1, m['title'] + ' | ' + first(m['body']))
ok(G.joined(js[:1])['title'] == '🚀 GLXY +8.1%: big jump', 'one jump')
nw = dt.datetime(2026, 12, 28, 7, tzinfo=dt.timezone.utc); idx = lambda **k: dict(dict(at='2026-12-28T05:40:00Z', items={'A': dict(t='A', sw=True), 'B': dict(t='B', pn=True, sw=True), 'C': dict(t='C', sw=True, old=1), 'D': dict(t='D', fh20=-20, qt=True)}), **k)
m = rarepush.message(idx(), nw); ok(m and m['title'] == '🌑 Rare fear signal: Panic Buy, Fear Swing' and 'Fear Swing: 2 stocks (A, B)' in m['body'] and 'not a buy call' in m['body'], str(m and m['body']))
ok(rarepush.message(idx(at='2026-12-26T05:40:00Z'), nw) is None and rarepush.message(idx(items={'D': dict(t='D', qt=True)}), nw) is None and rarepush.message({}, nw) is None, 'an old file, or no rare rule: silent')
# 7. words a beginner cannot know, or that sound as if the reader had bought (owner 28 Dec 2026: "take away everything that confuses")
import m4
b = dict(t='AAPL', src='stocks', kind='buy', px=187.2, stop=149.76, tg=191.1, entry=187.2, why='')
txt = [m4.text(x) for x in (b, dict(b, t='BTC', src='coins', half=True), dict(b, kind='sell', why='signal'), dict(b, kind='sell', why='stop'), dict(b, t='QQQ', src='intense', dd=-24, vix=41), dict(b, t='QQQ', src='intense', kind='sell'))]
txt += [(q['title'], q['body']) for q in (G.ai_message(dict(k='panic', sec=-8.2, br=70, worst=[('MU', 1)])), G.ai_message(dict(k='first', sec=-5.5, br=60, worst=[])), G.joined(js))]
bad = [w for a, c in txt for w in ('EMA', 'RSI', 'X1', 'Bought', 'dip', 'candle', 'GAP RADAR') if re.search(r'\b' + w + r'\b', a + ' ' + c)]
nt = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'notify.py'), encoding='utf-8').read(); bad += [w for w in ('X1, not', 'RSI(2) crossed', '\\nBought at', 'take profit reached') if w in nt]
ok(not bad, 'plain words only: ' + str(bad))
ok(all('stop' not in pushlib.one_line(c, 'buy').lower() for a, c in txt[4:5]) and 'stop 149.76' in pushlib.one_line(txt[0][1], 'buy'), 'the short line names a stop only when there is one')
# 8. a stop message says "now" only when the sale is possible now; the locked phone follows (judge, 29 Dec 2026)
import wolfdata as W, datetime as _dt
_s = W.session
for nm, sym, src, at, want in (('share after the close', 'AAPL', 'stocks', '2026-12-29T21:20:00+00:00', 'when the US market opens next'), ('share in the session', 'AAPL', 'stocks', '2026-12-29T16:00:00+00:00', 'now'),
                          ('share on a holiday', 'AAPL', 'stocks', '2026-12-25T16:00:00+00:00', 'when the US market opens next'), ('coin at night', 'BTC', 'coins', '2026-12-30T00:10:00+00:00', 'now')):
    W.session = lambda t=None, at=at: _s(_dt.datetime.fromisoformat(at))
    tx = m4.text(dict(b, t=sym, src=src, kind='sell', why='stop', px=149.76))[1].split('\n')[0]
    ok(tx.endswith(f'If not, sell {want}.') and 'already sold' not in tx, nm + ': ' + tx)
W.session = _s
print(f'info alerts: {P} passed, {F} failed'); sys.exit(1 if F else 0)
