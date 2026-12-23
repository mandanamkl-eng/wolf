"""One approximate price for one date, from everything together (23 Dec 2026, owner: "one logical approximate price that agrees with all timeframes and all other information of the stock").
At about 110 moments per symbol only the past is used: cycle line and momentum line of 1h, 4h and 1d, trend (price against its 20, 50 and 200-day average), last day, last 5 days, RSI, place in the
100-day range, and the market (S&P 500 against its 200-day average, its last 5 days). Target: the close 1, 3, 5 and 10 trading days later, in normal moves for that time.
Each model is learned on the first half of the time and judged on the second (14 days left out between them):
  start  no change          drift  the normal slow rise only          line  every timeframe's own line alone          all  everything together (ridge)
Run:  python3 one_price_backtest.py <folder with the candles of turn_size_walkforward.py>     (about 1 minute; keeps its table there)"""
import concurrent.futures as cf, json, os, sys
import numpy as np, pandas as pd, turn_size_walkforward as W
fm = W.fm; H = (1, 3, 5, 10); BARS = {'1h': (16, 24), '4h': (4, 6), '1d': (1, 1)}
TREND = ['ma20', 'ma50', 'ma200', 'r1', 'r5', 'rsi', 'place', 'spy200', 'spy5']; LINES = [a + k for k in BARS for a in ('c', 'm')]; ALL = LINES + TREND

def run(a):
    s, d = a; cr = s.endswith('-USD'); D = W.load(d, s, '1d'); hx = W.load(d, s, '1hx'); S = np.log(W.load(d, 'SPY', '1d')); S.index = [x.toordinal() for x in S.index.date]
    hx = hx[hx.index.minute == 0] if cr else hx[(hx.index.hour >= 4) & (hx.index.hour < 20) & hx.index.minute.isin([0, 30])]; F = {'1h': hx, '4h': hx.resample('4h', origin='start_day').last().dropna(), '1d': D}
    l = np.log(D.values); r = np.diff(l); o = np.array([x.toordinal() for x in D.index.date]); O = {k: np.array([x.toordinal() for x in v.index.date]) for k, v in F.items()}; out = []
    i0 = max(1001, int(np.searchsorted(o, O['4h'][min(700, len(O['4h']) - 1)]))); sp = S.values; so = S.index.values
    for i in range(i0, len(l) - 1, max(1, (len(l) - i0) // 110)):          # after the close of day i
        sd = W.day_size(r[:i]); x = dict(s=s, cr=cr, day=int(o[i])); L = {}
        for k, v in F.items():
            e = int(np.searchsorted(O[k], o[i], 'right')); h = v.values[max(0, e - 1001):e]; g, q = (fm.gprice(h), fm.gmomentum(h)) if len(h) >= 600 else (None, None)
            if not g or not q: break
            w = np.array([g['w0']] + g['f']); L[k] = (w, w.std() or 1, np.array(q['f']))
        if len(L) < 3: continue
        j = int(np.searchsorted(so, o[i], 'right')) - 1; up = np.maximum(r[i - 14:i], 0).sum(); hi, lo = l[i - 99:i + 1].max(), l[i - 99:i + 1].min()
        x.update({f'ma{n}': (l[i] - l[i - n + 1:i + 1].mean()) / sd / np.sqrt(n / 3) for n in (20, 50, 200)}, r1=r[i - 1] / sd, r5=(l[i] - l[i - 5]) / sd / 5 ** .5, rsi=2 * up / (np.abs(r[i - 14:i]).sum() or 1) - 1,
                 place=2 * (l[i] - lo) / ((hi - lo) or 1) - 1, spy200=np.sign(sp[j] - sp[j - 199:j + 1].mean()), spy5=(sp[j] - sp[j - 5]) / .02)
        for n in H:
            if i + n >= len(l): continue
            y = dict(x, h=n, y=(l[i + n] - l[i]) / sd / np.sqrt(n))
            for k, (w, sw, q) in L.items(): b = min(n * BARS[k][cr], 200); y['c' + k] = (w[b] - w[0]) / sw; y['m' + k] = q[:b].mean()
            out.append(y)
    return out

def ridge(A, c, lam): X, y = A[c].clip(-4, 4).values, A.y.clip(-4, 4).values; m = X.mean(0); s = X.std(0) + 1e-9; Z = (X - m) / s; b = np.linalg.solve(Z.T @ Z + lam * len(y) * np.eye(len(c)), Z.T @ (y - y.mean())); return lambda B: y.mean() + ((B[c].clip(-4, 4).values - m) / s) @ b
def judge(B, p, rng):
    y = B.y.values; e0, e1 = np.abs(y), np.abs(y - p); g = pd.DataFrame(dict(d=B.day.values // 7, a=e1 - e0, e=e0)).groupby('d').sum().values; i = rng.integers(0, len(g), (2000, len(g))); t = g[i].sum(1); q = np.quantile(t[:, 0] / t[:, 1], [.025, .975])
    return dict(error_vs_start_pct=round(100 * (e1.sum() / e0.sum() - 1), 2), ci95=[round(100 * v, 2) for v in q], direction_right=round(100 * float((np.sign(p) == np.sign(y)).mean()), 1), size_of_shift=round(float(np.abs(p).mean()), 3))

if __name__ == '__main__':
    d = sys.argv[1]; f = d + '/one_price.pkl'
    if not os.path.exists(f):
        with cf.ProcessPoolExecutor() as ex: pd.DataFrame([z for y in ex.map(run, [(s, d) for s in W.SYMS]) for z in y]).to_pickle(f)
    T = pd.read_pickle(f); res = {}
    for cr, nm in ((False, 'stocks'), (True, 'coins')):
        G = T[T.cr == cr]; q = G.day.median(); A, B = G[G.day < q - 14], G[G.day >= q]; rng = np.random.default_rng(7); R = dict(n=len(B), weeks=int((B.day // 7).nunique()), error_start=round(float(B.y.abs().mean()), 3), up_days=round(100 * float((B.y > 0).mean()), 1))
        R['drift'] = judge(B, float(A.y.mean()) * np.ones(len(B)), rng)
        for k in BARS: R['line ' + k] = judge(B, ridge(A, ['c' + k, 'm' + k], .05)(B), rng)
        for n, c in (('all lines', LINES), ('trend and market', TREND), ('all', ALL)): R[n] = judge(B, ridge(A, c, .3)(B), rng)
        R['all, by days ahead'] = {int(h): judge(B[B.h == h], ridge(A[A.h == h], ALL, .3)(B[B.h == h]), rng) for h in H}; res[nm] = R
    json.dump(res, open(os.path.join(W.HERE, 'one_price_backtest.json'), 'w'), indent=1)
    for a, R in res.items(): print(a); [print('  ', k, v) for k, v in R.items()]
