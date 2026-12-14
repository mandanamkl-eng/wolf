# -*- coding: utf-8 -*-
"""Acceptance 07: a gap through a stop yields a worse fill in the simulation (fill at the open, not at the stop level).
Also checks that the signal itself (entry bar, exit bar, reason) is unchanged by the correction.   python3 stop_gap_test.py"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import numpy as np, pandas as pd
import elcaro as E
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
n = 420; idx = pd.date_range('2020-01-01', periods=n, freq='1D')
c = pd.Series(100 + 8 * np.sin(np.arange(n) / 9.0), index=idx)
o = c.shift(1).fillna(c.iloc[0]); hi = np.maximum(c, o) * 1.002; lo = np.minimum(c, o) * 0.998
base = E.sig(c, pd.Series(hi, index=idx), pd.Series(lo, index=idx), '1D', buyz=99, sellz=99, stop=0.10, mx=10000)
eo = base.get('eo'); ok(eo is not None, 'synthetic series has an open trade')
k = n - 1 - eo + 3   # three bars after the entry: open gaps 30% below the entry
e = float(c.iloc[n - 1 - eo]); C2 = c.copy(); O2 = o.copy(); H2 = pd.Series(hi, index=idx).copy(); L2 = pd.Series(lo, index=idx).copy()
O2.iloc[k] = e * 0.70; C2.iloc[k] = e * 0.72; H2.iloc[k] = e * 0.73; L2.iloc[k] = e * 0.69
okS = pd.Series([i < k for i in range(n)], index=idx)   # no new entry after the gap bar, so 'last' is the exit
r = E.sig(C2, H2, L2, '1D', buyz=99, sellz=99, stop=0.10, mx=10000, op=O2, ok=okS)
L = r.get('last') or {}
ok(L.get('ev') == 'sell' and L.get('why') == 'stop', f'the gap bar closes the trade by the stop ({L})')
ok(abs(L.get('px', 0) - round(e * 0.70, 4)) < 1e-3, f'fill at the gap open {e*0.70:.4f}, not at the stop level {e*0.90:.4f} (got {L.get("px")})')
ok(abs(L.get('r', 0) - round(100 * (0.70 - 1 - 0.002), 2)) < 0.02, f'return -30.2% (got {L.get("r")})')
ok(L.get('buy_at') == base['last']['at'], 'entry bar unchanged by the correction')
# no gap: the stop level is used as before
O3 = O2.copy(); O3.iloc[k] = e * 0.95; L3 = L2.copy(); L3.iloc[k] = e * 0.85
r3 = E.sig(C2, H2, L3, '1D', buyz=99, sellz=99, stop=0.10, mx=10000, op=O3, ok=okS)
ok(abs((r3.get('last') or {}).get('px', 0) - round(e * 0.90, 4)) < 1e-3, 'without a gap the fill stays at the stop level')
# callers that pass no open keep the old behaviour (backwards compatible)
r4 = E.sig(C2, H2, L2, '1D', buyz=99, sellz=99, stop=0.10, mx=10000, ok=okS)
ok(abs((r4.get('last') or {}).get('px', 0) - round(e * 0.90, 4)) < 1e-3, 'no open series -> old stop-level fill (documented as optimistic)')
print(f'stop gap: {P} passed, {F} failed'); sys.exit(1 if F else 0)
