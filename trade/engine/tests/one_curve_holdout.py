"""Old way (paths added up) against the weighted average, on names that were NOT used to choose it (30 Dec 2026, owner: "test it on examples, it is the most important part of my app").
25 stocks + 12 coins, fixed before any result was seen; 2 years of hourly closes, for 5m to 30m the last 60 days of 5-minute closes. At every start only finished candles are used.
Result (mean distance to the real price at the named date): new 5.8% smaller than old, better in every timeframe (coins on 1M: too few names to say, there it was 4% larger); 1.4% LARGER than "the price stays as it is"; direction right in 49 of 100.
Same 80,640 prices, method of 30 Dec 2026 15:00 (the finished price holds to R1 / S1): mean miss 7.35% (before 7.36, "price stays" 7.26), direction 50 of 100: agreement on the page, no better forecast.
Run: python3 one_curve_holdout.py <folder of candles> <names, comma separated> <starts per name> <1h or 5m> <1 = also two looks> <out.pkl>   (names of the holdout: HOLD)"""
import concurrent.futures as cf, json, os, sys
import numpy as np, pandas as pd, turn_size_walkforward as W
from line_price_backtest import sr
fm = W.fm; F = .75

def lines(c, p):
    """srNow on closes: how far all turning points of the last 100 candles are above / below the price p (log), nearest first."""
    c = np.log(c[-100:]); n = len(c); w = 5; r = range(w, n - 2); hi = {i for i in r if c[i] >= c[i - w:i + w + 1].max()}; lo = {i for i in r if c[i] <= c[i - w:i + w + 1].min()}
    return sorted(c[i] - p for i in hi if c[i] > p + .002), sorted(p - c[i] for i in lo if c[i] < p - .002)

def step(u, L):
    """srStep: stops at a line; when that line is nearer than half of the way it goes through, less far the further the line is."""
    c = 99.
    for v in L[::-1]: c = v if u < 2 * v else min(u - v, c)
    return c

def run(a):
    s, d, NS, REF, JUMP = a; cr = s.endswith('-USD'); D1 = W.load(d, s, '1d'); r = np.diff(np.log(D1.values)); dd = np.array([x.toordinal() for x in D1.index.date[1:]])
    hx = W.load(d, s, '1hx'); hx = hx[hx.index.minute == 0] if cr else hx[(hx.index.hour >= 4) & (hx.index.hour < 20) & hx.index.minute.isin([0, 30])]; A = W.load(d, s, '1dmax')
    F5, F15 = W.load(d, s, '5m'), W.load(d, s, '15m'); rs = lambda x, q: x.resample(q, origin='start_day').last().dropna(); G = lambda v: A.groupby(A.index.tz_localize(None).to_period(v)).tail(1)
    X = {'5m': F5, '10m': rs(F5, '10min'), '15m': F15, '30m': rs(F15, '30min'), '1h': hx, '2h': rs(hx, '2h'), '3h': rs(hx, '3h'), '4h': rs(hx, '4h'), '8h': rs(hx, '8h'), '1d': A, '1w': G('W'), '1M': G('M')}
    MN = {'5m': 5, '10m': 10, '15m': 15, '30m': 30, '1h': 60, '2h': 120, '3h': 180, '4h': 240, '8h': 480}; ONEF = ('5m', '15m', '1h', '4h', '1d', '1w')
    td = np.array(sorted({x.toordinal() for v in (D1, X['15m'], hx) for x in v.index.date})); E, C, U = {}, {}, {}
    for k, x in X.items():
        m = x.index.hour * 60 + x.index.minute; day = x.index.normalize()
        if k in ('1d', '1w', '1M'): end = day + (pd.Timedelta(days=1) if cr else pd.Timedelta(minutes=960))
        elif cr: end = x.index + pd.Timedelta(minutes=MN[k])
        else:
            e = np.minimum(m + MN[k], 1200)
            if k == '1h': e = np.where(m == 540, 570, np.where((m >= 570) & (m % 60 == 30), np.minimum(m + 60, 960), e))
            end = day + pd.to_timedelta(e, unit='m')
        E[k], C[k], U[k] = end.as_unit('s').asi8, x.values, W.clock(end, cr, td)
    H, lh = E[REF], np.log(C[REF]); out = []; JP = []
    lo = 1200 if REF == '1h' else 3000; stp = max(6, (len(H) - lo - 60) // NS); LAST = None
    for i in [q for q0 in range(lo, len(H) - 60, stp) for q in ((q0, q0 + 2) if JUMP else (q0,))]:
        t0 = H[i]; j = np.searchsorted(dd, X[REF].index[i].toordinal()) - 1; sd = W.day_size(r[:j]) * (.67 if cr else .76); Z, Z0, B = {}, {}, {}
        for k in X:
            n = np.searchsorted(E[k], t0, 'right')      # finished candles only
            if n < (320 if k != '1M' else 60) or (t0 - E[k][n - 1]) > 40 * 86400: continue
            c = C[k][max(0, n - 1000):n]; g = fm.gprice(c); T = W.turns(g) if g else []; R, S = np.log(np.array(sr(c)) + 1e-12); B[k] = lines(c, lh[i])
            for old in (0, 1):
              P = lh[i]; ua = U[REF][i]; z = []
              for up, q, _ in T:
                e = n - 1 + q
                if e >= len(E[k]) or E[k][e] <= t0: break
                p0, st = P, F * sd * np.sqrt(max(0, U[k][e] - ua)); P += up * st; ua = U[k][e]
                if old:
                    if up > 0 and p0 + st / 2 < R < P: P = R
                    if up < 0 and p0 - st / 2 > S > P: P = S
                z.append((E[k][e], P - lh[i], up))
              if z: (Z0 if old else Z)[k] = z
        ZF, ZF0 = ({k: v for k, v in q.items() if k in ONEF} for q in (Z, Z0))
        if not ZF: continue
        at = lambda z, t: np.interp(t, [t0] + [v[0] for v in z], [0.] + [v[1] for v in z])
        # usual move of the symbol until a moment (half of its past moves were smaller); a = one unit
        us = lambda e: sd * np.sqrt(max(1e-9, np.interp(e, H, U[REF]) - U[REF][i]))
        tot = lambda e: sum(at(q, e) for q in ZF0.values())
        def capd(e): u = us(e); return u * np.tanh(tot(e) / u)
        def comb(e, wt):
            u = w_ = 0.
            for z in ZF.values():
                L = z[-1][0]; p = at(z, e); w = max(.02, 1 - (e - L) / max(1, L - t0)) if e > L else max(.02, (e - t0) / max(1, z[0][0] - t0)) if wt and e <= z[0][0] else 1.
                u += w * p; w_ += w
            return u / w_
        def lim(e): u = us(e); return float(np.clip(tot(e), -u, u))
        def mean(e): return tot(e) / max(1, len(Z))
        def fitted(S, Z, first):      # first = True: the labels the line agrees with come first (the app until 30 Dec 2026); False: by the dates alone, longer timeframe first
            # "fit" = what the app shows: the sum, with every turn of every frame moved until the line rises after each growth start and falls after each decline start
            N, node, edges, up_of = {}, [], [], {None: []}      # N: moment -> node; node: [moment, price, frames]
            def reach(x, y):
                todo, seen = [x], {x}
                while todo:
                    v = todo.pop()
                    if v == y: return True
                    for w in up_of[v]:
                        if w not in seen: seen.add(w); todo.append(w)
                return False
            cons, raw = [], lambda n: 0. if n is None else S(node[n][0])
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
                        else: n = len(node); node.append([e, S(e), set()]); up_of[n] = []
                        N[e] = n
                    node[n][2].add(k)
                    if n != a: cons.append((a, n, up, max(1e-4, .1 * abs(y - pu))))
                    a, pu = n, y
            rest = []
            for a, b, g, d in cons:
                if not first or g * (raw(b) - raw(a)) > 0: link(a, b, g, d)
                else: rest.append((a, b, g, d))
            for a, b, g, d in list(edges) if first else []:
                ta = t0 if a is None else node[a][0]
                for y in range(len(node)):
                    if ta < node[y][0] < node[b][0]:
                        if g * (raw(y) - raw(a)) >= 0: link(a, y, g, 0)
                        if g * (raw(b) - raw(y)) >= 0: link(y, b, g, 0)
            for c in rest: link(*c)
            BX = []
            def fit():
                for it in range(3000):
                    bad = False
                    if it < 400:
                        for v, (a, b) in zip(node, BX): v[1] = min(b, max(a, v[1]))
                    for a, b, g, d in edges:
                        d = d if it < 200 else min(d, 2e-4); need = d - g * (node[b][1] - (node[a][1] if a is not None else 0))
                        if need > max(d * .02, 1e-5):
                            bad = True
                            if a is None: node[b][1] += g * need
                            else:      # new: the far price gives way, the near one hardly (by their usual moves)
                                ca, cb = us(node[a][0]), us(node[b][0]); w = .5 if first else ca / (ca + cb); node[a][1] -= g * need * w; node[b][1] += g * need * (1 - w)
                    if not bad: break
            fit()
            if not first:      # as in the app since 30 Dec 2026: the finished price holds to the R / S lines of its own chart
                BX = [(-min([us(v[0])] + [step(-v[1], B[k][1]) for k in v[2]]), min([us(v[0])] + [step(v[1], B[k][0]) for k in v[2]])) for v in node]; fit()
            return N, node
        FIT = {'old': fitted(tot, Z0, True), 'new': fitted(lambda e: comb(e, 1), Z, False)}
        if JUMP and LAST and LAST[0] == i - 2:
            for mode in FIT:
                q = sorted((v[0], v[1]) for v in FIT[mode][1]); tx = [t0] + [v[0] for v in q]; ty = [0.] + [v[1] for v in q]
                for k, z in LAST[1].items():
                    for e, v in z[mode]:
                        if e > t0: JP.append((s, cr, mode, k, abs(np.interp(e, tx, ty) + lh[i] - v), abs(lh[i] - lh[i - 2])))
            LAST = None; continue
        LAST = (i, {k: {m: [(e, FIT[m][1][FIT[m][0][e]][1] + lh[i]) for e, _, _ in z] for m in FIT} for k, z in Z.items()})
        for k, z in Z.items():
            for o, (e, y, up) in enumerate(z):
                b = np.searchsorted(H, e, 'right')
                if b <= i + 1 or b >= len(H): break
                vo, vn = (FIT[m][1][FIT[m][0][e]][1] for m in ('old', 'new')); seg = lh[i + 1:b] - lh[i]; x = seg[-1]; tch = lambda q: bool(seg.max() >= q if q >= 0 else seg.min() <= q); sc = us(e)
                out.append((s, cr, k, o, H[i], e, np.exp(lh[i]), sc, x, vo, vn, tch(vo), tch(vn), tch(-vo), tch(-vn)))
    return out, JP

HOLD = 'ADBE BABA BMY C DE DELL F GE GM GS HD IBM JNJ LLY LULU MCD MRNA NKE PYPL QCOM SBUX SHOP T UBER XLE ADA-USD AVAX-USD LINK-USD LTC-USD BCH-USD DOT-USD XLM-USD NEAR-USD TRX-USD BNB-USD ATOM-USD ALGO-USD'.split()

if __name__ == '__main__':
    d, syms, NS, REF, JUMP, OUT = sys.argv[1], sys.argv[2].split(','), int(sys.argv[3]), sys.argv[4], int(sys.argv[5]), sys.argv[6]
    with cf.ProcessPoolExecutor(4) as ex: R = list(ex.map(run, [(s, d, NS, REF, JUMP) for s in syms]))
    pd.DataFrame([z for r in R for z in r[0]], columns='s cr tf o t e px sc x vo vn ro rn mo mn'.split()).to_pickle(OUT); pd.DataFrame([z for r in R for z in r[1]], columns='s cr m tf j dp'.split()).to_pickle(OUT + '.j'); print(OUT, sum(len(r[0]) for r in R), sum(len(r[1]) for r in R))
