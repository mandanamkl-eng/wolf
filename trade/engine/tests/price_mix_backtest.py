"""Can anything make the estimated price land closer to the real price? (owner, 23 Dec 2026: "as close to the future as possible; mix something with the cycle code if it helps").
Ingredients named before the test: how much of the cycle-code step to keep, the symbol's own 2-day momentum, its distance from its long average (1000 hourly closes), SPY's 2-day move.
Weights are fitted on the OLDER half of the starts and judged once on the NEWER half. Measure: mean distance between estimate and real price on that date, next to "price stays where it is".
Run:  python3 price_mix_backtest.py <folder with the candles of turn_size_walkforward.py>"""
import concurrent.futures as cf, json, os, sys
import numpy as np, pandas as pd, turn_size_walkforward as W
import one_curve_backtest as O

def extra(a):
    s, d = a; cr = s.endswith('-USD')
    hx = W.load(d, s, '1hx'); hx = hx[hx.index.minute == 0] if cr else hx[(hx.index.hour >= 4) & (hx.index.hour < 20) & hx.index.minute.isin([0, 30])]
    sp = W.load(d, 'SPY', '1hx'); sp = sp[sp.index.minute.isin([0, 30])]
    ts, l = hx.index.as_unit('s').asi8, np.log(hx.values); st, sl = sp.index.as_unit('s').asi8, np.log(sp.values); out = {}
    for i in range(1200, len(hx) - 60, max(40, (len(hx) - 1300) // 110)):
        k = np.searchsorted(st, ts[i], 'right') - 1
        out[i] = (int(ts[i]), l[i] - l[i - 35], l[i] - l[i - 1000:i].mean(), sl[k] - sl[max(0, k - 35)])
    return out

def lad(X, y, it=40):
    w = np.ones(len(y))
    for _ in range(it):
        b = np.linalg.lstsq(X * np.sqrt(w)[:, None], y * np.sqrt(w), rcond=None)[0]; w = 1 / np.maximum(np.abs(y - X @ b), 1e-4)
    return b

if __name__ == '__main__':
    d = sys.argv[1]
    with cf.ProcessPoolExecutor() as ex: R = list(ex.map(O.run, [(s, d) for s in W.SYMS]))
    res = {}
    for cr, name in ((False, 'stocks'), (True, 'coins')):
        rows = []
        for s, out in zip(W.SYMS, R):
            if s.endswith('-USD') != cr: continue
            E = extra((s, d))
            for z in out:
                if z[1] != 'fit': continue
                v, x, i, scale = z[10:14]; t0, mom, far, spy = E[i]; rows.append((t0, v, x, mom, far, spy, max(scale, 1e-4), z[4]))
        T = pd.DataFrame(rows, columns='t v x mom far spy scale days'.split()); old = T.t < T.t.median(); A, B = T[old], T[~old]
        err = lambda g, p: float(np.abs(g.x - p).mean() * 100)
        out = dict(n_old=len(A), n_new=len(B), price_stays=err(B, 0), cycle_code_full_step=err(B, B.v))
        keep = min([k / 20 for k in range(0, 21)], key=lambda k: np.abs((A.x - k * A.v) / A.scale).mean()); out['share_of_step_fitted_on_old'] = keep; out['cycle_code_scaled'] = err(B, keep * B.v)
        for cols in (['v'], ['v', 'mom'], ['v', 'far'], ['v', 'spy'], ['v', 'mom', 'far', 'spy']):
            b = lad((A[cols].values / A.scale.values[:, None]), (A.x / A.scale).values); p = B[cols].values @ b
            out['mix ' + '+'.join(cols)] = err(B, p); out['weights ' + '+'.join(cols)] = [round(float(q), 3) for q in b]
        out['share_that_is_best_on_new_data'] = {str(k / 4): err(B, k / 4 * B.v) for k in range(5)}
        res[name] = out
    json.dump(res, open(os.path.join(W.HERE, 'price_mix_backtest.json'), 'w'), indent=1); print(json.dumps(res))
