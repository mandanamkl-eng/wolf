"""The box "Normal move: about half were smaller" (sizeLad in trade/index.html): how many real moves of 5 minutes, 1 hour, 4 hours, 1 day and 1 week were smaller than the number shown?
Candles of turn_size_walkforward.py; intraday inside the regular session only (coins: all day).   python3 ladder_backtest.py <folder>"""
import sys, numpy as np, turn_size_walkforward as W
R = {}
for s in W.SYMS:
    cr = s.endswith('-USD'); a = W.load(sys.argv[1], s, '1d'); r = np.diff(np.log(a.values)); dd = np.array([x.toordinal() for x in a.index.date[1:]]); b = .67 if cr else .76
    size = {int(dd[j]): W.day_size(r[:j]) for j in range(200, len(r))}; K = lambda k: ('coins' if cr else 'stocks', k)
    for k, h, u in (('1D', 1, .9 if cr else 1), ('1W', 7 if cr else 5, 6.3 if cr else 5)): R.setdefault(K(k), []).append(np.array([abs(r[j:j + h].sum()) <= b * size[int(dd[j])] * np.sqrt(u) for j in range(200, len(r) - h)]))
    x = W.load(sys.argv[1], s, '5m'); d = np.array([t.toordinal() for t in x.index.date]); m = (x.index.hour * 60 + x.index.minute).values; v = np.log(x.values); ts = x.index.as_unit('s').asi8
    for k, n in (('5m', 1), ('1h', 12), ('4h', 48)):
        ok = (ts[n:] - ts[:-n] == n * 300) & (cr | ((d[n:] == d[:-n]) & (m[:-n] >= 570) & (m[n:] < 960))); z = np.array([size.get(int(q), np.nan) for q in d[n:]]) * np.sqrt(n * 5 / 1440 * .9 if cr else .45 * n * 5 / 390)
        q = ok & np.isfinite(z); R.setdefault(K(k), []).append(np.abs(v[n:] - v[:-n])[q] <= b * z[q])
for k in R: q = [100 * g.mean() for g in R[k]]; print(*k, 'moves', sum(map(len, R[k])), 'smaller than shown %.1f%%' % (100 * np.concatenate(R[k]).mean()), 'per symbol %.0f-%.0f%%' % (min(q), max(q)))
