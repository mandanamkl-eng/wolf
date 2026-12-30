# -*- coding: utf-8 -*-
"""Re-test of two things the Invest page shows: the "12 months" range and the three optional limit orders, on every name of the universe.
python3 retest_steps.py <folder with one price table per name, SYMBOL_*.pkl or SYMBOL.csv, adjusted closes>  -> retest_steps.json (the page's sentences come from it)
Look: every month-end 2011 to 2025, only data known on that day (at most 10 years back), then the 252 trading days after it.
Range: the same distribution of 12-month returns as analyze.py. Orders: the same price-history steps as analyze.py uses for "value unclear"; with a real value the page
puts a cap on them (90, 78, 67% of value), so there they lie at or under these and are reached less often. Money 30/30/40, what is not filled stays cash. No costs.
Only companies that still trade today: real results were lower."""
import sys, os, glob, json
import numpy as np, pandas as pd
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))


def one(f):
    d = pd.read_pickle(f) if f.endswith('.pkl') else pd.read_csv(f, index_col=0, parse_dates=True)
    c = d['Close' if 'Close' in d else 'adjclose'].dropna(); c = c[c > 0]
    if c.index.tz is not None: c.index = c.index.tz_localize(None)
    coin = '-USD_' in os.path.basename(f); Y = 365 if coin else 252; cone, stp = [], []
    if len(c) < 800: return coin, cone, stp
    vals, idx = c.values, c.index
    for m in c.resample('ME').last().index:
        if not pd.Timestamp('2010-12-31') <= m <= pd.Timestamp('2025-12-31'): continue
        t = idx.searchsorted(m, side='right') - 1
        if t < 0 or t + Y >= len(c): continue
        w = c.iloc[:t + 1]; w = w[w.index >= w.index[-1] - pd.Timedelta(days=3660)]
        if len(w) < 500: continue
        px = float(w.iloc[-1]); fut = vals[t + Y] / px - 1; r = (w.shift(-Y) / w - 1).dropna()
        if len(r) >= 250: q = np.percentile(r.values, [10, 25, 75, 90]); cone.append((m.year, *q, fut))
        if coin: continue   # the coin steps have their own test (45% of 38 cases)
        yd = [float((g / g.cummax() - 1).min()) for _, g in w.groupby(w.index.year) if len(g) >= 40]; dm, dw = abs(np.median(yd)), abs(min(yd))
        hi, lo = float(w.iloc[-252:].max()), float(w.iloc[-504:].min())
        s = [(hi - r_ * (hi - lo) + hi * (1 - h_)) / 2 for r_, h_ in zip((.382, .5, .618), (dm, (dm + dw) / 2, dw))]
        for k in (1, 2): s[k] = min(s[k], s[k - 1] * .93)
        if px <= s[0]: continue   # step 1 is already reached: nothing to wait for
        nxt, end = vals[t + 1:t + 127], vals[t + Y]; hit = [bool((nxt <= x).any()) for x in s]
        stp.append((m.year, fut, *hit, sum(wt * (end / s[k] - 1 if hit[k] else 0) for k, wt in enumerate((.3, .3, .4)))))
    return coin, cone, stp


def rng(C): return dict(n=len(C), middle_held=round(100 * float(((C.f >= C.p25) & (C.f <= C.p75)).mean()), 1), outer_held=round(100 * float(((C.f >= C.p10) & (C.f <= C.p90)).mean()), 1))
def ords(S): return dict(n=len(S), step1=round(100 * float(S.h1.mean()), 1), step2=round(100 * float(S.h2.mean()), 1), step3=round(100 * float(S.h3.mean()), 1), wait_mean=round(100 * float(S.plan.mean()), 1), now_mean=round(100 * float(S.f.mean()), 1),
                         wait_median=round(100 * float(S.plan.median()), 1), now_median=round(100 * float(S.f.median()), 1), now_better=round(100 * float((S.f > S.plan).mean()), 1))


if __name__ == '__main__':
    U = {l.split('#')[0].strip().upper().replace('.', '-') for l in open(os.path.join(HERE, 'universe.txt')) if l.strip()}
    fs = [f for f in sorted(glob.glob(os.path.join(sys.argv[1], '*'))) if f.endswith(('_max_True.pkl', '.csv')) and (os.path.basename(f).split('_')[0].replace('.csv', '') in U or '-USD_' in f)]
    C, S, K, ns, nk = [], [], [], 0, 0
    with ProcessPoolExecutor(os.cpu_count()) as ex:
        for coin, c, s in ex.map(one, fs, chunksize=8):
            if coin: K += c; nk += bool(c)
            else: C += c; S += s; ns += bool(c)
    col = ['y', 'p10', 'p25', 'p75', 'p90', 'f']; C = pd.DataFrame(C, columns=col); K = pd.DataFrame(K, columns=col); S = pd.DataFrame(S, columns=['y', 'f', 'h1', 'h2', 'h3', 'plan'])
    res = dict(made=str(pd.Timestamp.now().date()), data='Yahoo daily closes adjusted for splits and dividends', method=__doc__.split('\n', 2)[2].strip(), stocks=ns, coins=nk, range=rng(C), range_halves={'2011-2017': rng(C[C.y <= 2017]), '2018-2025': rng(C[C.y >= 2018])},
               range_coins=rng(K) if len(K) else None, orders=ords(S), orders_halves={'2011-2017': ords(S[S.y <= 2017]), '2018-2025': ords(S[S.y >= 2018])}, orders_by_year={int(y): ords(g) for y, g in S.groupby('y')})
    json.dump(res, open(os.path.join(HERE, 'retest_steps.json'), 'w'), indent=1); print(json.dumps({k: v for k, v in res.items() if k != 'orders_by_year'}, indent=1))
