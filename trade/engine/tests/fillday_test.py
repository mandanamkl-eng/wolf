"""A finished session without a daily candle is built from intraday candles; an unfinished or half-loaded one is not."""
import os, sys, types
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import numpy as np, pandas as pd, fillday as F
P = Q = 0
def ok(c, m):
    global P, Q
    if c: P += 1
    else: Q += 1; print('FAIL', m)
days = pd.bdate_range('2026-12-01', '2026-12-23'); NY = 'America/New_York'
def daily(skip=(), tz=NY):
    i = [d for d in days if str(d)[:10] not in skip]; v = np.arange(len(i)) + 100.; x = pd.DataFrame(dict(Open=v, High=v + 1, Low=v - 1, Close=v, Volume=1.), pd.DatetimeIndex(i)); return x.tz_localize(tz) if tz else x
def intra(day, a='09:30', n=26, f='15min', px=134.):
    i = pd.date_range(f'{day} {a}', periods=n, freq=f, tz=NY); c = px + np.arange(n) * .01; return pd.DataFrame(dict(Open=c - .005, High=c + .2, Low=c - .3, Close=c, Volume=10.), i.tz_convert('UTC'))
now = pd.Timestamp('2026-12-23T16:00Z'); h = pd.concat([intra('2026-12-21'), intra('2026-12-22'), intra('2026-12-23', n=6)])
d, a = F.fill_days(daily({'2026-12-22', '2026-12-23'}), h, now)
ok(a == ['2026-12-22'], f'only the missing finished day: {a}'); ok(abs(d.Close.iloc[-1] - 134.25) < 1e-9 and str(d.index[-1])[:10] == '2026-12-22', 'close = last regular candle')
ok(abs(d.High.iloc[-1] - 134.45) < 1e-9 and abs(d.Low.iloc[-1] - 133.7) < 1e-9 and d.Volume.iloc[-1] == 260, 'high, low and volume of the whole day'); ok(d.index.is_monotonic_increasing and d.index.is_unique and d.index.tz is not None, 'order and time zone kept')
ok(F.fill_days(daily({'2026-12-22'}), h, now)[1] == ['2026-12-22'], 'hole in the middle (today is there already)'); ok(F.fill_days(daily(), h, now)[1] == [], 'nothing missing: nothing added')
ok(F.fill_days(daily({'2026-12-23'}), h, now)[1] == [], 'today during the session is not a finished day'); ok(F.fill_days(daily({'2026-12-23'}), intra('2026-12-23'), pd.Timestamp('2026-12-23T21:20Z'))[1] == ['2026-12-23'], 'today after the close is')
ok(F.fill_days(daily({'2026-12-22'}), intra('2026-12-22', a='11:00', n=20), now)[1] == [], 'the morning is missing: not filled'); ok(F.fill_days(daily({'2026-12-22'}), intra('2026-12-22', n=5), now)[1] == [], 'the afternoon is missing: not filled')
ok(F.fill_days(daily({'2026-12-22'}, None), h, now)[0].index.tz is None, 'candles without a time zone work too')
pre = intra('2026-12-22', a='04:00', n=64); q = F.fill_days(daily({'2026-12-22'}), pre, now)[0]; r = pre[(pre.index.tz_convert(NY).hour * 60 + pre.index.tz_convert(NY).minute >= 570) & (pre.index.tz_convert(NY).hour < 16)]; ok(abs(float(q[q.index.strftime('%Y-%m-%d') == '2026-12-22'].Close.iloc[0]) - r.Close.iloc[-1]) < 1e-9, 'pre-market and after-hours candles are left out')
calls = []
class T:
    def __init__(s, t): pass
    def history(s, **k): return pd.concat([intra(str(x)[:10], n=7, f='60min') for x in days[-5:-1]])
yf = types.SimpleNamespace(Ticker=T, download=lambda b, **k: (calls.append(b), {t: pd.concat([intra(str(x)[:10], n=7, f='60min') for x in days[-5:-1]]) for t in b})[1])
D, done = F.fill_many({'AAA': daily({'2026-12-22', '2026-12-23'}, None), 'BBB': daily({'2026-12-23'}, None)}, yf=yf, now=now); ok(done == {'AAA': ['2026-12-22']} and calls == [['AAA']], f'list: only the symbol with a hole is asked for: {done} {calls}')
calls.clear(); ok(F.fill_many({'BBB': daily({'2026-12-23'}, None)}, yf=yf, now=now)[1] == {} and not calls, 'no hole: no extra download')
print(f'missing day: {P} passed, {Q} failed'); sys.exit(1 if Q else 0)
