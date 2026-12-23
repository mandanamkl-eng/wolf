"""The approximate price of a turn, tied to the chart of the same timeframe (23 Dec 2026, owner: one simple price that agrees with the cycle line, R1/S1 and the other timeframes).
Until a "Decline start" the line rises, so the price of that date lies above the step before; until a "Growth start" it lies below. One step = F x a normal move for its own time, and it stops at the
R / S line of the chart (nearest clear turning point of the last 100 candles, mainSR in index.html). Only the candles until the start are used. Two questions:
  reached   did the price touch the shown price before or at that date (closes only, so a little too low)?
  error     how far off is it at that date, against simply keeping the start price?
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
    td = np.array(sorted({x.toordinal() for v in (D1, F['15m'], hx) for x in v.index.date})); out = []
    for k, x in F.items():
        if k != '1d': x = x[-6000:]
        c, N = x.values, len(x)
        if N < 700: continue
        m = x.index.hour * 60 + x.index.minute; day = x.index.normalize()
        if cr: end = day + pd.Timedelta(days=1) if k == '1d' else x.index + pd.Timedelta(minutes=W.MIN[k])
        elif k == '1d': end = day + pd.Timedelta(minutes=960)
        else:
            e = np.minimum(m + W.MIN[k], 1200)
            if k == '1h': e = np.where(m == 540, 570, np.where((m >= 570) & (m % 60 == 30), np.minimum(m + 60, 960), e))
            end = day + pd.to_timedelta(e, unit='m')
        U, l, ts = W.clock(end, cr, td), np.log(c), end.as_unit('s').asi8; n0 = max(600, min(1001, N - 300))
        for i in range(n0, N - 3, max(5, (N - n0 - 30) // 70)):
            j = np.searchsorted(dd, x.index[i].toordinal()) - 1; g = fm.gprice(c[max(0, i - 1000):i + 1]) if j >= 200 else None
            if not g: continue
            sd = W.day_size(r[:j]) * (.67 if cr else .76); R, S = np.log(np.array(sr(c[:i + 1])) + 1e-12); T = W.turns(g)
            for f in FS:
                for cap in (0, 1):
                    P, pi = l[i], i
                    for o, (up, n, _) in enumerate(T):     # up +1 = a top of the line = Decline start
                        e = i + n
                        if e >= N or ts[e] - ts[i] > 14 * 86400: break
                        P0, st = P, f * sd * np.sqrt(max(0, U[e] - U[pi])); P = P + up * st; hit = False
                        if cap and up > 0 and P0 < R < P: P, hit = R, True
                        if cap and up < 0 and P0 > S > P: P, hit = S, True
                        seg = l[i + 1:e + 1]; q = (seg.max() >= P if P >= l[i] else seg.min() <= P)
                        out.append((s, cr, k, ts[i], o, f, cap, hit, bool(q), abs(l[e] - P) - abs(l[e] - l[i]), abs(l[e] - l[i]), abs(P - P0) / sd)); pi = e
    return out

if __name__ == '__main__':
    with cf.ProcessPoolExecutor() as ex: T = pd.DataFrame([z for y in ex.map(run, [(s, sys.argv[1]) for s in W.SYMS]) for z in y], columns='s cr tf t o f cap hit reached de e0 step'.split())
    res = {}
    for (cr, f, cap), g in T.groupby(['cr', 'f', 'cap']):
        wk = lambda q: [round(100 * float(v), 1) for v in np.quantile(q.groupby(q.t // 604800).reached.mean(), [.1, .9])]
        res[f"{'coins' if cr else 'stocks'} F={f} level={cap}"] = dict(n=len(g), reached=round(100 * g.reached.mean(), 1), first=round(100 * g[g.o == 0].reached.mean(), 1), error_vs_start_pct=round(100 * g.de.sum() / g.e0.sum(), 1), at_level=round(100 * g.hit.mean(), 1), reached_at_level=round(100 * g[g.hit].reached.mean(), 1) if cap else None, by_tf={k: round(100 * v, 1) for k, v in g.groupby('tf').reached.mean().items()}, weeks_10_90=wk(g))
    json.dump(res, open(os.path.join(W.HERE, 'line_price_backtest.json'), 'w'), indent=1); [print(k, v) for k, v in res.items()]
