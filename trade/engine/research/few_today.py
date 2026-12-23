"""What "the few that matter" would say for one stock on one day, with the exact combination counted over all stocks and over the stock itself.
Run: python3 few_today.py d1.pkl NVDA 2026-12-17"""
import sys, json, pickle, numpy as np, pandas as pd, few_facts as FF
O, Hh, L, C, V, spy, vix = FF.load(sys.argv[1]); sym, day = sys.argv[2], pd.Timestamp(sys.argv[3]); keep = C.index >= FF.START
ret, drop, jump, up = FF.outcomes(O, Hh, L); r1 = C.pct_change(fill_method=None); d200 = C / C.rolling(200).mean() - 1
def show(name, f):
    f = (f & keep[:, None]) if hasattr(f, 'values') else f; m = f.values & ret.notna().values; own = m[:, C.columns.get_loc(sym)]
    g = lambda y, mm: round(100 * float(np.nanmean(y.values[mm].astype(float))), 1) if mm.sum() else None
    o = ret.notna().values & keep[:, None]
    print(json.dumps(dict(fact=name, n=int(m.sum()), drop=g(drop, m), jump=g(jump, m), up=g(up, m), avg=round(float(np.nanmean(ret.values[m])), 2), ordinary=dict(drop=g(drop, o), jump=g(jump, o), up=g(up, o)), own_n=int(own.sum()), own_drop=int(np.nansum(drop.values[:, C.columns.get_loc(sym)][own])), own_jump=int(np.nansum(jump.values[:, C.columns.get_loc(sym)][own])))))
print(sym, str(day)[:10], 'close', round(float(C.loc[day, sym]), 2), 'vs 200-day %.1f%%' % (100 * d200.loc[day, sym]), 'day %.1f%%' % (100 * r1.loc[day, sym]))
show('20% or more under 200-day average', d200 <= -0.20)
show('rose 8% or more today', r1 >= 0.08)
show('both', (d200 <= -0.20) & (r1 >= 0.08))
show('any day', C.notna())
