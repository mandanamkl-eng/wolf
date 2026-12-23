"""Do the cycle chart and the momentum chart know the approximate price? (23 Dec 2026, owner: "a scientific backtest must stand behind the approximate prices, computed with the same cycle and momentum charts")
Walk-forward: at every start only the candles until then go into fm.gprice (price cycle) and fm.gmomentum (momentum cycle), the two lines drawn in the app. For the first four
turns of the cycle line within 14 days, four prices are compared with the price that really came, in normal moves for that time:
  start   the start price itself (no forecast)
  shown   the rough price of the app (turnPath: one normal step up or down from turn to turn)
  line    start price + b1 * change of the cycle line + b2 * mean of the momentum line; b1, b2 fitted on the first half of the time, judged on the second
  agree   direction only, where both charts point the same way
Error bars: whole calendar days are resampled (all symbols of one day move together).
Run:  python3 turn_price_backtest.py <folder with the candles of turn_size_walkforward.py>"""
import concurrent.futures as cf, json, os, sys
import numpy as np, pandas as pd
import turn_size_walkforward as W
fm = W.fm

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
        U, lc, ts = W.clock(end, cr, td), np.log(c), end.as_unit('s').asi8; n0 = max(600, min(1001, N - 300))
        for i in range(n0, N - 3, max(5, (N - n0 - 30) // 70)):
            j = np.searchsorted(dd, x.index[i].toordinal()) - 1
            if j < 200: continue
            h = c[max(0, i - 1000):i + 1]; g, q = fm.gprice(h), fm.gmomentum(h)
            if not g or not q: continue
            sd, w, v = W.day_size(r[:j]), np.array([g['w0']] + g['f']), np.array(q['f']); sw = w.std() or 1; pi, P = i, 0.
            for o, (up, n, _) in enumerate(W.turns(g)):
                e = i + n
                if e >= N or ts[e] - ts[i] > 14 * 86400: break
                u = U[e] - U[i]; P += up * (.67 if cr else .76) * sd * np.sqrt(max(0, U[e] - U[pi])); pi = e
                if u > 0: z = sd * np.sqrt(u); out.append((s, cr, k, ts[i], o, (lc[e] - lc[i]) / z, P / z, (w[n] - w[0]) / sw, v[:n].mean(), up, z))
    return out

def boot(day, x, n=2000):
    """95% interval of a mean, whole days resampled."""
    g = pd.DataFrame(dict(d=day, x=x)).groupby('d').x.agg(['sum', 'count']).values; i = np.random.default_rng(7).integers(0, len(g), (n, len(g))); b = g[i].sum(1); return [float(v) for v in np.quantile(b[:, 0] / b[:, 1], [.025, .975])]

def judge(T):
    A, B = T[T.fit], T[~T.fit]; X = lambda g: g[['cyc', 'mom']].values; b = np.linalg.lstsq(X(A), A.y.clip(-4, 4).values, rcond=None)[0]; p = X(B) @ b; y = B.y.values; day = B.day.values; e0 = np.abs(y); R = lambda v: [round(100 * float(q), 1) for q in np.atleast_1d(v)]
    hit = lambda k: dict(n=int(k.sum()), right=R((np.sign(y[k]) == np.sign(B.cyc.values[k])).mean())[0], ci95=R(boot(day[k], np.sign(y[k]) == np.sign(B.cyc.values[k]))))
    same = np.sign(B.cyc.values) == np.sign(B.mom.values); d1, d2 = np.abs(y - B.shown.values) - e0, np.abs(y - p) - e0; hp = np.sign(y) == np.sign(p)
    return dict(n=len(B), days=int(B.day.nunique()), b=[round(float(v), 4) for v in b], error_start=round(float(e0.mean()), 3), shown_error_vs_start_pct=R(d1.mean() / e0.mean())[0], shown_ci95=R(np.array(boot(day, d1)) / e0.mean()),
                line_error_vs_start_pct=round(100 * float(d2.mean() / e0.mean()), 2), line_ci95=[round(100 * v / float(e0.mean()), 2) for v in boot(day, d2)], line_direction=dict(right=R(hp.mean())[0], ci95=R(boot(day, hp))), cycle=hit(B.cyc.values != 0), agree=hit(same), disagree=hit(~same))

if __name__ == '__main__':
    with cf.ProcessPoolExecutor() as ex: rows = [z for y in ex.map(run, [(s, sys.argv[1]) for s in W.SYMS]) for z in y]
    T = pd.DataFrame(rows, columns='s cr tf t o y shown cyc mom up z'.split()); T['day'] = T.t // 86400
    # first half / second half of the time, 14 days left out between them so that no first-half outcome reaches into the second
    q = T.groupby(['cr', 'tf']).t.transform('median'); T['fit'] = T.t < q; gap = (T.t >= q) & (T.t < q + 14 * 86400) & T.tf.isin(['1h', '4h', '1d']); T = T[~gap]
    res = dict(turns=len(T), symbols=int(T.s.nunique()), unit='normal moves for that time; negative error_vs_start = better than the start price')
    for cr, nm in ((False, 'stocks'), (True, 'coins')):
        G = T[T.cr == cr]; res[nm] = dict(all=judge(G), first_turn=judge(G[G.o == 0]), by_timeframe={k: judge(g) for k, g in G.groupby('tf')})
    json.dump(res, open(os.path.join(W.HERE, 'turn_price_backtest.json'), 'w'), indent=1)
    for a in ('stocks', 'coins'):
        for k, v in [('all', res[a]['all']), ('first', res[a]['first_turn'])] + list(res[a]['by_timeframe'].items()): print(a, k, json.dumps(v))
