"""Position sizing test for WOLF Swing: the exact replay trades (stop included), one account, marked to market every day.
For each 'share of the account per trade' and 'max open trades': yearly growth, deepest fall of the account, worst year, worst day."""
import numpy as np, json, sys
z = np.load('stocks.npz', allow_pickle=True); C = z['C']; dates = z['dates'].astype('datetime64[D]'); si = {s: i for i, s in enumerate(z['syms'])}
di = {str(d): i for i, d in enumerate(dates)}
S = json.load(open('live/replay_state.json')); T = [c for c in S['closed'] if c['kind'] == 'stocks' and c['t'] in si and c['entry_d'] in di and c['exit_d'] in di]
T.sort(key=lambda c: c['entry_d']); print('trades', len(T))
by_entry = {}
for c in T: by_entry.setdefault(di[c['entry_d']], []).append(c)
def run(f, K, a, b):
    eq_cash = 1.0; pos = []; curve = []; skipped = 0; taken = 0; maxopen = 0
    for d in range(a, b):
        # exits first (at the exit price, costs are inside r)
        keep = []
        for p in pos:
            if p['x'] == d: eq_cash += p['a'] * (1 + p['r'] / 100)
            else: keep.append(p)
        pos = keep
        eq = eq_cash + sum(p['a'] * (p['last']) for p in pos)
        for c in by_entry.get(d, []):
            if di[c['exit_d']] <= d: # same-day in/out
                if len(pos) < K and eq_cash >= f * eq * 0.999: eq_cash += f * eq * c['r'] / 100; taken += 1
                else: skipped += 1
                continue
            amt = f * eq
            if len(pos) >= K or eq_cash < amt * 0.999: skipped += 1; continue
            eq_cash -= amt; pos.append(dict(a=amt, r=c['r'], x=di[c['exit_d']], s=si[c['t']], e=c['entry'], last=1.0)); taken += 1
        for p in pos:
            px = C[p['s'], d]
            if px == px: p['last'] = px / p['e']
        maxopen = max(maxopen, len(pos))
        curve.append(eq_cash + sum(p['a'] * p['last'] for p in pos))
    cv = np.array(curve); yrs = (b - a) / 252; cagr = cv[-1] ** (1 / yrs) - 1
    dd = (cv / np.maximum.accumulate(cv) - 1).min(); day = (cv[1:] / cv[:-1] - 1).min()
    ys = {}; 
    for i, v in zip(range(a, b), cv): ys[str(dates[i])[:4]] = v
    yv = list(ys.values()); yr = [yv[0] - 1] + [yv[i] / yv[i - 1] - 1 for i in range(1, len(yv))]
    return dict(cagr=cagr, dd=dd, day=day, worst_year=min(yr), neg_years=sum(1 for x in yr if x < 0), nyears=len(yr), skipped=skipped / (skipped + taken), maxopen=maxopen)
a0 = di[T[0]['entry_d']]; mid = min(i for d, i in di.items() if d >= '2016-01-01'); end = len(dates)
out = []
for f in [0.02, 0.03, 0.05, 0.075, 0.10, 0.15, 0.20, 0.33, 0.50, 1.0]:
    for K in [999] + ([5] if f in (0.05, 0.10, 0.20) else []) + ([10] if f in (0.05, 0.10) else []):
        r1 = run(f, K, a0, mid); r2 = run(f, K, mid, end); ra = run(f, K, a0, end)
        out.append(dict(f=f, K=K, h1=r1, h2=r2, all=ra))
        print(f"{int(f*1000)/10:>5}% K={K:<4}| 05-15: {r1['cagr']*100:5.1f}%/y dd {r1['dd']*100:6.1f}% | 16-26: {r2['cagr']*100:5.1f}%/y dd {r2['dd']*100:6.1f}% | all: {ra['cagr']*100:5.1f}%/y dd {ra['dd']*100:6.1f}% worstY {ra['worst_year']*100:6.1f}% negY {ra['neg_years']}/{ra['nyears']} worstDay {ra['day']*100:5.1f}% skip {ra['skipped']*100:4.0f}% maxopen {ra['maxopen']}")
json.dump(out, open('sizing.json', 'w'))
# buy & hold SPY-like reference: equal-weight universe is biased; skip. Stop-loss effect on the account per trade:
print('one stop at 15%:', {f: round(f * 15.4, 2) for f in [0.05, 0.075, 0.10, 0.20]})
