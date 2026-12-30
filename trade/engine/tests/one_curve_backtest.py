"""One price for one date on every timeframe (23 Dec 2026, owner: "one logical price that agrees in all timeframes; never up here and down there").
Each timeframe gives its own path (line_price_backtest.py: three quarters of a normal move per step, stop at R / S). The app shows the weighted AVERAGE of these paths, fitted to every frame's turns (mode "fit"), so a date has the same price wherever you look:
a frame counts fully from its first to its last known turn, less before and after. Mode "sum" = the paths added up, as the app did until 30 Dec 2026 (it counted one move up to six times). At every start only the candles until then are used. Frames: 1h, 4h, 1d, 1w (2 years) and also 5m, 15m (last 60 days).
  reached   touched by that date (closes)      error   how far off, against keeping the start price      first_opposite  the same distance the OTHER way: when it is as high as 'first', the direction adds nothing
  own_way   the step goes the way the line of that timeframe goes
Run:  python3 one_curve_backtest.py <folder with the candles of line_price_backtest.py>   (about 1 minute)"""
import concurrent.futures as cf, json, os, sys
import numpy as np, pandas as pd, turn_size_walkforward as W
from line_price_backtest import sr
fm = W.fm; F = .75

def run(a):
    s, d = a; cr = s.endswith('-USD'); D1 = W.load(d, s, '1d'); r = np.diff(np.log(D1.values)); dd = np.array([x.toordinal() for x in D1.index.date[1:]])
    hx = W.load(d, s, '1hx'); hx = hx[hx.index.minute == 0] if cr else hx[(hx.index.hour >= 4) & (hx.index.hour < 20) & hx.index.minute.isin([0, 30])]; A = W.load(d, s, '1dmax')
    X = {'5m': W.load(d, s, '5m'), '15m': W.load(d, s, '15m'), '1h': hx, '4h': hx.resample('4h', origin='start_day').last().dropna(), '1d': A, **{q: A.groupby(A.index.tz_localize(None).to_period(v)).tail(1) for q, v in (('1w', 'W'),)}}
    td = np.array(sorted({x.toordinal() for v in (D1, X['15m'], hx) for x in v.index.date})); E, C, U = {}, {}, {}
    for k, x in X.items():
        m = x.index.hour * 60 + x.index.minute; day = x.index.normalize()
        if k in ('1d', '1w', '1M'): end = day + (pd.Timedelta(days=1) if cr else pd.Timedelta(minutes=960))
        elif cr: end = x.index + pd.Timedelta(minutes=W.MIN[k])
        else:
            e = np.minimum(m + W.MIN[k], 1200)
            if k == '1h': e = np.where(m == 540, 570, np.where((m >= 570) & (m % 60 == 30), np.minimum(m + 60, 960), e))
            end = day + pd.to_timedelta(e, unit='m')
        E[k], C[k], U[k] = end.as_unit('s').asi8, x.values, W.clock(end, cr, td)
    H, lh = E['1h'], np.log(C['1h']); out = []
    for i in range(1200, len(H) - 60, max(40, (len(H) - 1300) // 110)):
        t0 = H[i]; j = np.searchsorted(dd, X['1h'].index[i].toordinal()) - 1; sd = W.day_size(r[:j]) * (.67 if cr else .76); Z = {}
        for k in X:
            n = np.searchsorted(E[k], t0, 'right')      # finished candles only
            if n < 320 or (t0 - E[k][n - 1]) > 40 * 86400: continue
            c = C[k][max(0, n - 1000):n]; g = fm.gprice(c); T = W.turns(g) if g else []; P = lh[i]; ua = U['1h'][i]; R, S = np.log(np.array(sr(c)) + 1e-12); z = []
            for up, q, _ in T:
                e = n - 1 + q
                if e >= len(E[k]) or E[k][e] <= t0: break
                p0, st = P, F * sd * np.sqrt(max(0, U[k][e] - ua)); P += up * st; ua = U[k][e]
                if up > 0 and p0 + st / 2 < R < P: P = R
                if up < 0 and p0 - st / 2 > S > P: P = S
                z.append((E[k][e], P - lh[i], up))
            if z: Z[k] = z
        at = lambda z, t: np.interp(t, [t0] + [v[0] for v in z], [0.] + [v[1] for v in z])
        def avg(e):
            u = w_ = 0.
            for z in Z.values():
                L = z[-1][0]; w = max(.02, 1 - (e - L) / max(1, L - t0)) if e > L else max(.02, (e - t0) / max(1, z[0][0] - t0)) if e <= z[0][0] else 1.
                u += w * at(z, e); w_ += w
            return u / w_
        # "fit" = what the app shows: the average, with every turn of every frame moved until the line rises after each growth start and falls after each decline start
        N, node, edges, up_of = {}, [], [], {None: []}      # N: moment -> node; node: [moment, price, frames]
        def reach(x, y):
            todo, seen = [x], {x}
            while todo:
                v = todo.pop()
                if v == y: return True
                for w in up_of[v]:
                    if w not in seen: seen.add(w); todo.append(w)
            return False
        cons, raw = [], lambda n: 0. if n is None else avg(node[n][0])
        def link(a, b, g, d):
            lo, hi = (a, b) if g > 0 else (b, a)
            if reach(hi, lo): return False
            up_of[lo].append(hi); edges.append((a, b, g, d)); return True
        for k in list(Z)[::-1]:      # the longer timeframe first
            a, pu = None, 0.
            for e, y, up in Z[k]:
                n = N.get(e)
                if n is None:
                    near = [(abs(v[0] - e), i) for i, v in enumerate(node) if abs(v[0] - e) <= 3600 and k not in v[2]]
                    if near: n = min(near)[1]
                    else: n = len(node); node.append([e, avg(e), set()]); up_of[n] = []
                    N[e] = n
                node[n][2].add(k)
                if n != a: cons.append((a, n, up, max(1e-4, .1 * abs(y - pu))))
                a, pu = n, y
        # as in the app: first what the sum already says (and no invented dip inside such a step), only then the other labels where that bends nothing
        rest = []
        for a, b, g, d in cons:
            if g * (raw(b) - raw(a)) > 0: link(a, b, g, d)
            else: rest.append((a, b, g, d))
        for a, b, g, d in list(edges):
            ta = t0 if a is None else node[a][0]
            for y in range(len(node)):
                if ta < node[y][0] < node[b][0]:
                    if g * (raw(y) - raw(a)) >= 0: link(a, y, g, 0)
                    if g * (raw(b) - raw(y)) >= 0: link(y, b, g, 0)
        for c in rest: link(*c)
        for _ in range(3000):
            bad = False
            for a, b, g, d in edges:
                need = d - g * (node[b][1] - (node[a][1] if a is not None else 0))
                if need > max(d * .02, 1e-5):
                    bad = True
                    if a is None: node[b][1] += g * need
                    else: node[a][1] -= g * need / 2; node[b][1] += g * need / 2
            if not bad: break
        for mode in ('own', 'sum', 'fit'):
            for k, z in Z.items():
                pv = 0.
                for o, (e, y, up) in enumerate(z):
                    v = y if mode == 'own' else node[N[e]][1] if mode == 'fit' else sum(at(q, e) for q in Z.values()); b = np.searchsorted(H, e, 'right')
                    if b <= i + 1 or b >= len(H): break
                    seg = lh[i + 1:b] - lh[i]; x = seg[-1]; out.append((cr, mode, k, o, (e - t0) / 86400, bool(seg.max() >= v if v >= 0 else seg.min() <= v), bool(seg.max() >= -v if v < 0 else seg.min() <= -v), abs(x - v) - abs(x), abs(x), (v - pv) * up >= 0, abs(v) / (sd * np.sqrt(max(1e-9, U['1h'][b - 1] - U['1h'][i]))), v, x, i, sd * np.sqrt(max(1e-9, U['1h'][b - 1] - U['1h'][i])))); pv = v
    return out

if __name__ == '__main__':
    with cf.ProcessPoolExecutor() as ex: T = pd.DataFrame([z for y in ex.map(run, [(s, sys.argv[1]) for s in W.SYMS]) for z in y], columns='cr mode tf o wait reached mirror de e0 own size v x i scale'.split())
    p = lambda v: round(100 * float(v), 1); f = lambda g: dict(n=len(g), reached=p(g.reached.mean()), first=p(g[g.o == 0].reached.mean()), first_opposite=p(g[g.o == 0].mirror.mean()), beyond_usual_move=p((g[g.o == 0]['size'] > 1.02).mean()), error_vs_start_pct=p(g.de.sum() / g.e0.sum()), own_way=p(g.own.mean()), shown_in_normal_moves=round(float(g['size'].median()), 2))
    res = {f"{'coins' if cr else 'stocks'} {m}": {**f(g), 'by_tf': {k: f(q) for k, q in g.groupby('tf')}, 'by_wait': {str(k): f(q) for k, q in g.groupby(pd.cut(g.wait, [0, 1, 7, 30, 120, 400]), observed=True)}} for (cr, m), g in T.groupby(['cr', 'mode'])}
    json.dump(res, open(os.path.join(W.HERE, 'one_curve_backtest.json'), 'w'), indent=1); [print(k, json.dumps(v)) for k, v in res.items()]
