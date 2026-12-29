"""WOLF Swing over 20 years, stored (23 Dec 2026: "the run is not stored, so it could not be repeated").
The engine's own step() is run for every past day (the live code is the tested code): buy the best signal of the day at the next open, at most 3 a week,
safety stop 15%, sell at the open after the first close above the EMA 20 or after 20 days, 0.2% cost a trade.
Beside it: what buying the same stocks at any moment for the same time gave, and how many extra full stop losses the average survives,
because the stock list is today's (companies that died are missing, which flatters every test on it).
Run: python3 swing_replay.py d1.pkl out.json     (d1.pkl = dict symbol -> daily OHLC frame from Yahoo, auto-adjusted)"""
import sys, os, json, pickle, numpy as np, pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import m4

def run(D, start='2006-01-01'):
    X = {}
    for t, df in D.items():
        df = df.astype('float64'); df.index = df.index.tz_localize(None) if df.index.tz is not None else df.index
        if len(df) > 260: X[t] = m4.indicators(df)
    days = sorted(set().union(*[set(x.index[x.index >= start]) for x in X.values()]))
    sig = {}
    for t, x in X.items():
        for d in x.index[x.sig.values & (x.index >= start)]: sig.setdefault(d, []).append(t)
    S = {}; msgs = []
    for d in days:
        need = set(sig.get(d, [])) | set(S.get('open', {}).keys())
        m4.step(S, {t: X[t] for t in need}, d, 'stocks', msgs)
    return S, X, days

def stats(r):
    r = np.array(r, float); return dict(n=int(len(r)), win=round(100 * float((r > 0).mean()), 1), avg=round(float(r.mean()), 2), med=round(float(np.median(r)), 2), worst=round(float(r.min()), 1)) if len(r) else dict(n=0)

if __name__ == '__main__':
    D = pickle.load(open(sys.argv[1], 'rb')); S, X, days = run(D); C = S['closed']
    r = [c['r'] for c in C]; A = stats(r); yrs = {}
    for c in C: yrs.setdefault(c['entry_d'][:4], []).append(c['r'])
    hold = [np.busday_count(c['entry_d'], c['exit_d']) for c in C]; h = int(round(float(np.median(hold))))
    # no rule: every possible start in the same stocks and years, open to open over the median holding time, same cost
    b = np.concatenate([(x.O.values[h:] / x.O.values[:-h] - 1 - 0.002)[(x.index[:-h] >= '2006-01-01')] for x in X.values() if len(x) > h + 1]) * 100
    b = b[np.isfinite(b)]; B = stats(b)
    # no rule, but only on days the stock is in the same uptrend the rule asks for (close and EMA 50 above EMA 200)
    u = np.concatenate([(x.O.values[h + 1:] / x.O.values[1:-h] - 1 - 0.002)[((x.C > x.e200) & (x.e50 > x.e200)).values[:-h - 1] & (x.index[:-h - 1] >= '2006-01-01')] for x in X.values() if len(x) > h + 2]) * 100
    u = u[np.isfinite(u)]; U = stats(u)
    first = [c['r'] for c in C if c['entry_d'] < '2016-07-01']; second = [c['r'] for c in C if c['entry_d'] >= '2016-07-01']
    stop = sum(1 for c in C if c['why'] == 'stop'); tot = sum(r)
    surv = round(100 * tot / (len(r) * (15.2 + A['avg'])), 1) if A['avg'] > 0 else 0   # share of trades that would have to become a full stop loss (-15.2%) to bring the average to zero
    out = dict(made='2026-12-23', symbols=len(X), first_day=str(days[0])[:10], last_day=str(days[-1])[:10], cost_pct=0.2, entry='next day open', all=A, first_half=stats(first), second_half=stats(second),
               by_year={y: stats(v) for y, v in sorted(yrs.items())}, losing_years=[y for y, v in sorted(yrs.items()) if np.mean(v) < 0], stopped_pct=round(100 * stop / max(1, len(C)), 1), median_hold_days=h,
               any_moment=B, any_moment_in_uptrend=U, extra_stop_losses_to_zero_pct=surv, trades=C)
    json.dump(out, open(sys.argv[2], 'w'), separators=(',', ':'))
    print(json.dumps({k: v for k, v in out.items() if k not in ('trades', 'by_year')}, indent=1)); print({y: (v['n'], v['win'], v['avg']) for y, v in out['by_year'].items()})
