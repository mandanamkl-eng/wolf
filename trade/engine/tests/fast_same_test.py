# -*- coding: utf-8 -*-
"""The two faster calculations of 26 Dec 2026 must give exactly the old values: fm.hvv (momentum line) and the band edges in elcaro.elc.
Offline, invented candles. Run: python fast_same_test.py"""
import os, sys
import numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import fm, elcaro as E
bad = n = 0
def ok(name, c):
    global bad, n
    n += 1; bad += not c
    if not c: print('FAIL', name)
def slow_hvv(c):
    c = np.asarray(c, float); out = np.full(len(c), np.nan)
    for t in range(49, len(c)):
        s = 0.0
        for i in range(49): s += fm.KV[i] * (c[t - i] - c[t - i - 1])
        out[t] = s
    return out
r = np.random.default_rng(1)
for N in (0, 1, 48, 49, 50, 51, 130, 1001, 4000):
    for sc in (1e-6, 1, 5e4):
        c = sc * np.exp(np.cumsum(r.normal(0, .02, N)))
        ok(f'hvv {N} {sc}', np.array_equal(slow_hvv(c), fm.hvv(c), equal_nan=True))
for N in (110, 111, 140, 199, 205, 260, 3000):
    for sc in (1e-6, 1, 5e4):
        c = pd.Series(sc * np.exp(np.cumsum(r.normal(0, .02, N))), index=pd.date_range('2025-01-01', periods=N, freq='h', tz='UTC'))
        e = E.elc(c)
        if e is None: ok(f'elc none {N}', N < 114); continue
        vv = E.vol_of(c).values; sN = float(E.vol_of(c).rolling(100, min_periods=50).std(ddof=0).iloc[-1]); n0 = N - len(e['vh'])
        for k, q in (('hb', 89.5), ('lb', 10.5)):
            ok(f'{k} {N} {sc}', e[k] == [round(float(np.percentile(vv[i - 33:i + 1], q)) / sN, 2) for i in range(n0, N)])
print(f'fast = same: {n - bad} passed, {bad} failed'); sys.exit(bool(bad))
