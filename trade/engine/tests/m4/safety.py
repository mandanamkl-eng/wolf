"""Safety layers for WOLF Swing, judged on both halves. A filter only decides whether a NEW buy is taken (known at the signal close)."""
import numpy as np, json
z = np.load('stocks.npz', allow_pickle=True); C = z['C']; dates = z['dates'].astype('datetime64[D]'); syms = list(z['syms']); si = {s: i for i, s in enumerate(syms)}
di = {str(d): i for i, d in enumerate(dates)}
def ema(x, n):
    o = np.empty_like(x); a = 2 / (n + 1); v = x[0]
    for i, c in enumerate(x): v = c if i == 0 else a * c + (1 - a) * v; o[i] = v
    return o
spy = C[si['SPY']]; vix = C[si['^VIX']]; e200 = ema(spy, 200); e50 = ema(spy, 50)
hi252 = np.array([spy[max(0, i - 251):i + 1].max() for i in range(len(spy))])
S = json.load(open('live/replay_state.json')); T = [c for c in S['closed'] if c['kind'] == 'stocks' and c['t'] in si and c['entry_d'] in di and c['exit_d'] in di and c['sig_d'] in di]
T.sort(key=lambda c: c['entry_d'])
F = {
 'none': lambda i: True,
 'SPY>EMA200': lambda i: spy[i] > e200[i],
 'SPY>EMA200 & VIX<30': lambda i: spy[i] > e200[i] and vix[i] < 30,
 'VIX<30': lambda i: vix[i] < 30,
 'VIX<25': lambda i: vix[i] < 25,
 'SPY within 10% of 1y high': lambda i: spy[i] >= 0.90 * hi252[i],
 'SPY within 15% of 1y high': lambda i: spy[i] >= 0.85 * hi252[i],
 'SPY<EMA200 (opposite)': lambda i: spy[i] <= e200[i],
}
mid = min(i for d, i in di.items() if d >= '2016-01-01'); a0 = di[T[0]['entry_d']]; end = len(dates)
def stats(tr):
    r = np.array([c['r'] for c in tr]); 
    if not len(r): return 'n=0'
    g = r[r > 0].sum(); l = -r[r < 0].sum()
    return f"n={len(r):5d} win {100*(r>0).mean():4.1f}% avg {r.mean():+.2f}% PF {g/l:4.2f} worst {r.min():5.0f}%"
def run(tr, f, K, a, b):
    by = {}
    for c in tr: by.setdefault(di[c['entry_d']], []).append(c)
    cash = 1.0; pos = []; cv = []
    for d in range(a, b):
        keep = []
        for p in pos:
            if p['x'] == d: cash += p['a'] * (1 + p['r'] / 100)
            else: keep.append(p)
        pos = keep; eq = cash + sum(p['a'] * p['last'] for p in pos)
        for c in by.get(d, []):
            amt = f * eq
            if len(pos) >= K or cash < amt * 0.999: continue
            if di[c['exit_d']] <= d: cash += amt * c['r'] / 100; continue
            cash -= amt; pos.append(dict(a=amt, r=c['r'], x=di[c['exit_d']], s=si[c['t']], e=c['entry'], last=1.0))
        for p in pos:
            px = C[p['s'], d]
            if px == px: p['last'] = px / p['e']
        cv.append(cash + sum(p['a'] * p['last'] for p in pos))
    cv = np.array(cv); cagr = cv[-1] ** (252 / (b - a)) - 1; dd = (cv / np.maximum.accumulate(cv) - 1).min()
    ys = {}
    for i, v in zip(range(a, b), cv): ys[str(dates[i])[:4]] = v
    yv = list(ys.values()); yr = [yv[0] - 1] + [yv[i] / yv[i - 1] - 1 for i in range(1, len(yv))]
    return cagr, dd, min(yr), sum(1 for x in yr if x < 0), len(yr)
res = {}
for name, fn in F.items():
    tr = [c for c in T if fn(di[c['sig_d']])]
    h1 = [c for c in tr if c['entry_d'] < '2016-01-01']; h2 = [c for c in tr if c['entry_d'] >= '2016-01-01']
    print(f"\n== {name}: kept {100*len(tr)/len(T):.0f}% of trades\n   05-15 {stats(h1)}\n   16-26 {stats(h2)}")
    for f, K in [(0.05, 10), (0.10, 5), (0.10, 10), (0.05, 20)]:
        r1 = run(tr, f, K, a0, mid); r2 = run(tr, f, K, mid, end); ra = run(tr, f, K, a0, end)
        print(f"   {int(f*100):>2}% x max {K:<2}: 05-15 {r1[0]*100:5.1f}%/y dd {r1[1]*100:6.1f}% | 16-26 {r2[0]*100:5.1f}%/y dd {r2[1]*100:6.1f}% | all {ra[0]*100:5.1f}%/y dd {ra[1]*100:6.1f}% worstY {ra[2]*100:6.1f}% negY {ra[3]}/{ra[4]}")
        res[f'{name}|{f}|{K}'] = dict(h1=r1, h2=r2, all=ra)
json.dump(res, open('safety.json', 'w'))
