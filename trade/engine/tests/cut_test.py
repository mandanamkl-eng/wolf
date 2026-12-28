# -*- coding: utf-8 -*-
"""4h candles start at the same New York time all year, whatever season the first day has (28 Dec 2026)."""
import sys, os, collections
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')))
import numpy as np, pandas as pd, elcaro as E
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
def hours(a, b, h0, h1, m=30):
    ix = pd.DatetimeIndex([pd.Timestamp(d.year, d.month, d.day, h, m) for d in pd.date_range(a, b) if d.dayofweek < 5 for h in range(h0, h1)]).tz_localize('America/New_York')
    c = 100 + np.arange(len(ix)) * .01; return pd.DataFrame(dict(Open=c, High=c + 1, Low=c - 1, Close=c + .5, Volume=1.), index=ix)
hm = lambda x: sorted(collections.Counter(x.index.strftime('%H:%M')))
for a in ('2025-01-27', '2025-04-01', '2025-11-20'):
    h = hours(a, '2027-04-10', 9, 16); x = E.cut(h, '4h', '9h30min', E.AG); ok(hm(x) == ['09:30', '13:30'] and len(x) == 2 * len(set(h.index.date)), f'regular hours from {a}: {hm(x)}')
    e = hours(a, '2027-04-10', 4, 20, 0); ok(hm(E.cut(e, '4h', '0h', E.AGV)) == ['04:00', '08:00', '12:00', '16:00'] and hm(E.cut(e, '2h', '0h', E.AG)) == ['%02d:00' % i for i in range(4, 20, 2)] and hm(E.cut(h, '8h', '9h30min', E.AG)) == ['09:30'], f'extended hours, 2h and 8h from {a}')
d = h[h.index.date == h.index[0].date()]; r = E.cut(h, '4h', '9h30min', E.AG).iloc[0]; ok((r.Open, r.High, r.Low, r.Close) == (d.Open.iloc[0], d.High.iloc[:4].max(), d.Low.iloc[:4].min(), d.Close.iloc[3]), 'open, high, low, close of the first four hours')
w = hours('2025-01-06', '2025-03-07', 9, 16); old = w.resample('4h', origin='start_day', offset='9h30min').agg(E.AG).dropna(); ok(E.cut(w, '4h', '9h30min', E.AG).equals(old), 'inside one season nothing changes')
ix = pd.date_range('2025-01-01', '2025-12-31', freq='1h', tz='UTC'); u = pd.DataFrame({k: np.arange(len(ix), dtype=float) for k in ('Open', 'High', 'Low', 'Close')}, index=ix); ok(E.cut(u, '4h', '0h', E.AG).equals(u.resample('4h', origin='start_day').agg(E.AG).dropna()), 'coins unchanged')
n = u.tz_convert('America/New_York'); x = E.cut(n, '4h', '0h', E.AG); ok(x.index.is_unique and x.index.is_monotonic_increasing and set(x.index.hour) <= {0, 4, 8, 12, 16, 20}, 'round-the-clock data over both clock changes')
print(f'4h cut: {P} passed, {F} failed'); sys.exit(1 if F else 0)
