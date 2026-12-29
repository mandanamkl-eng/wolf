"""The approximate price of a turn, tied to the chart of the same timeframe (23 Dec 2026, owner: one simple price that agrees with the cycle line, R1/S1 and the other timeframes).
Until a "Decline start" the line rises, so the price of that date lies above the step before; until a "Growth start" it lies below. One step = F x a normal move for its own time, and it stops at the
R / S line of the chart (nearest clear turning point of the last 100 candles, mainSR in index.html). Only the candles until the start are used. Two questions:
  reached   did the price touch the shown price before or at that date (closes only, so a little too low)?
  error     how far off is it at that date, against simply keeping the start price?
Every turn counts, however far away (owner: "1D has no price at all"): 1w and 1M come from the whole daily history. by_wait = the same numbers by the time between the start and the turn;
size = the real move at that date in normal moves (median, 1 = the size shown is right).
Run:  python3 line_price_backtest.py <folder with the candles of turn_size_walkforward.py>"""
import concurrent.futures as cf, json, os, sys
import numpy as np, pandas as pd, turn_size_walkforward as W
fm = W.fm; FS = (.5, .75, 1.)

def sr(c):
    """mainSR on closes: nearest turning point above and below in the last 100 candles."""
    c = c[-100:]; n = len(c); p = c[-1]; w = 5; h = [c[i] for i in range(w, n - 2) if c[i] >= c[i - w:i + w + 1].max()]; l = [c[i] for i in range(w, n - 2) if c[i] <= c[i - w:i + w + 1].min()]
    return min([v for v in h if v > p * 1.002], default=np.inf), max([v for v in l if v < p * .998], default=0.)

def run(a):
    s, d = a; cr = s.endswith('-USD'); D1 = W.load(d, s, '1d'); r = np.diff(np.log(D1.values)); dd = np.array([x.toordinal() for x in D1.index.date[1:]])
    hx = W.load(d, s, '1hx'); hx = hx[hx.index.minute == 0] if cr else hx[(hx.index.hour >= 4) & (hx.index.hour < 20) & hx.index.minute.isin([0, 30])]
    F = {'5m': W.load(d, s, '5m'), '15m': W.load(d, s, '15m'), '1h': hx, '4h': hx.resample('4h', origin='start_day').last().dropna(), '1d': D1}
    A = W.load(d, s, '1dmax'); ra = np.diff(np.log(A.values)); da = np.array([x.toordinal() for x in A.index.date[1:]])
    F['1w'], F['1M'] = (A.groupby(A.index.tz_localize(None).to_period(q)).tail(1) for q in ('W', 'M'))
    td = np.array(sorted({x.toordinal() for v in (A, D1, F['15m'], hx) for x in v.index.date})); out = []
    for k, x in F.items():
        lg = k in ('1w', '1M'); rr, dr = (ra, da) if lg else (r, dd); L = np.log(A.values) if lg else None
        if k != '1d': x = x[-6000:]
        c, N = x.values, len(x)
        if N < (320 if lg else 700): continue
        m = x.index.hour * 60 + x.index.minute; day = x.index.normalize()
        if cr: end = day + pd.Timedelta(days=1) if k == '1d' or lg else x.index + pd.Timedelta(minutes=W.MIN[k])
        elif k == '1d' or lg: end = day + pd.Timedelta(minutes=960)
        else:
            e = np.minimum(m + W.MIN[k], 1200)
            if k == '1h': e = np.where(m == 540, 570, np.where((m >= 570) & (m % 60 == 30), np.minimum(m + 60, 960), e))
            end = day + pd.to_timedelta(e, unit='m')
        U, l, ts = W.clock(end, cr, td), np.log(c), end.as_unit('s').asi8; n0 = 310 if lg else max(600, min(1001, N - 300)); at = np.searchsorted(A.index.as_unit('ns').asi8, x.index.as_unit('ns').asi8) if lg else None
        for i in range(n0, N - 3, max(2 if lg else 5, (N - n0 - 30) // 70)):
            j = np.searchsorted(dr, x.index[i].toordinal()) - 1; g = fm.gprice(c[max(0, i - 1000):i + 1]) if j >= 200 else None
            if not g: continue
            sd = W.day_size(rr[:j + (1 if lg else 0)]) * (.67 if cr else .76); R, S = np.log(np.array(sr(c[:i + 1])) + 1e-12); T = W.turns(g)
            for f in FS:
                for cap in (0, 1, 2):     # 0 no stop, 1 stop at every R / S, 2 only when the line is at least half a step away (used in the app)
                    P, pi = l[i], i
                    for o, (up, n, _) in enumerate(T):     # up +1 = a top of the line = Decline start
                        e = i + n
                        if e >= N: break
                        P0, st = P, f * sd * np.sqrt(max(0, U[e] - U[pi])); P = P + up * st; hit = False
                        mn = st / 2 if cap == 2 else 0
                        if cap and up > 0 and P0 + mn < R < P: P, hit = R, True
                        if cap and up < 0 and P0 - mn > S > P: P, hit = S, True
                        seg = L[at[i] + 1:at[e] + 1] if lg else l[i + 1:e + 1]; q = (seg.max() >= P if P >= l[i] else seg.min() <= P)
                        out.append((s, cr, k, ts[i], o, f, cap, hit, bool(q), abs(l[e] - P) - abs(l[e] - l[i]), abs(l[e] - l[i]), abs(P - P0) / sd, (ts[e] - ts[i]) / 86400, abs(l[e] - l[i]) / (sd * np.sqrt(max(1e-9, U[e] - U[i]))))); pi = e
    return out

if __name__ == '__main__':
    with cf.ProcessPoolExecutor() as ex: T = pd.DataFrame([z for y in ex.map(run, [(s, sys.argv[1]) for s in W.SYMS]) for z in y], columns='s cr tf t o f cap hit reached de e0 step wait size'.split())
    res = {}
    for (cr, f, cap), g in T.groupby(['cr', 'f', 'cap']):
        wk = lambda q: [round(100 * float(v), 1) for v in np.quantile(q.groupby(q.t // 604800).reached.mean(), [.1, .9])]
        res[f"{'coins' if cr else 'stocks'} F={f} level={cap}"] = dict(n=len(g), reached=round(100 * g.reached.mean(), 1), first=round(100 * g[g.o == 0].reached.mean(), 1), error_vs_start_pct=round(100 * g.de.sum() / g.e0.sum(), 1), at_level=round(100 * g.hit.mean(), 1), reached_at_level=round(100 * g[g.hit].reached.mean(), 1) if cap else None, by_tf={k: round(100 * v, 1) for k, v in g.groupby('tf').reached.mean().items()}, weeks_10_90=wk(g), first_by_tf={k: round(100 * v, 1) for k, v in g[g.o == 0].groupby('tf').reached.mean().items()},
            by_wait={str(k): dict(n=len(v), reached=round(100 * v.reached.mean(), 1), error_vs_start_pct=round(100 * v.de.sum() / v.e0.sum(), 1), size=round(float(v['size'].median()), 2)) for k, v in g.groupby(pd.cut(g.wait, [0, 1, 14, 60, 180, 400, 800, 1e5]), observed=True)})
    json.dump(res, open(os.path.join(W.HERE, 'line_price_backtest.json'), 'w'), indent=1); [print(k, v) for k, v in res.items()]
