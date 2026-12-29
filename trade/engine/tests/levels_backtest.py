"""Levels around the price: how often is each level touched in the next 4-hour candle, in the next day and in the next 10 days? (23 Dec 2026, owner: "have a look at the prices in Next 4 hours")
Two sizes are compared on the same past candles (41 symbols, hourly 2 years, daily 10 years, real highs and lows):
  old   the spread of the last 40 four-hour candles / the last 20 days, the same for every candle of the day
  new   the size used by Growth & Decline: one normal day (day_size) x the share of a day's movement in that candle. The short afternoon candle of a stock is therefore smaller than the morning one, which holds the night gap.
Run:  python3 levels_backtest.py <folder for the candles>   (about 20 seconds, writes levels_backtest.json)"""
import concurrent.futures as cf, json, os, sys, urllib.request
import numpy as np, pandas as pd, turn_size_walkforward as W
SRC = {'60m_hl': 'range=730d&interval=60m', '1d_hl': 'range=10y&interval=1d'}
K = (.5, 1., 1.75); QU, QD = {0: (.795, 1.451, 2.494), 1: (.636, 1.458, 2.918)}, {0: (.467, 1.24, 2.417), 1: (.574, 1.294, 2.506)}   # the 10-day lines, unchanged

def get(a):
    s, k, d = a; p = f'{d}/{s}_{k}.json'
    if os.path.exists(p): return
    for _ in range(4):
        try:
            r = json.load(urllib.request.urlopen(urllib.request.Request(f'https://query1.finance.yahoo.com/v8/finance/chart/{s}?{SRC[k]}', headers={'User-Agent': 'Mozilla/5.0'}), timeout=30))['chart']['result'][0]
            q = r['indicators']['quote'][0]; json.dump(dict(t=r['timestamp'], **{x: q[x] for x in ('high', 'low', 'close')}), open(p, 'w')); return
        except Exception as e: err = e
    raise err

def load(d, s, k):
    j = json.load(open(f'{d}/{s}_{k}.json')); return pd.DataFrame({x: j[x] for x in ('high', 'low', 'close')}, index=pd.to_datetime(j['t'], unit='s', utc=True).tz_convert('America/New_York')).dropna()

def run(a):
    s, d = a; cr = s.endswith('-USD'); D, h = load(d, s, '1d_hl'), load(d, s, '60m_hl'); r = np.diff(np.log(D.close.values)); dd = np.array([x.toordinal() for x in D.index.date[1:]]); out = []
    def add(kind, i, C, H, L, n, a, b):
        c = np.log(C[i - 1]); out.append((s, cr, kind, a / b, np.log(H[i:i + n].max()) - c, c - np.log(L[i:i + n].min()), a, b))
    H, L, C = D.high.values, D.low.values, D.close.values; we = D.index.dayofweek.values > 4
    for i in range(211, len(D) - 10):
        sd, a = W.day_size(r[:i - 1]), np.std(r[i - 21:i - 1]); u = np.where(we[i:i + 10], W.WK, 1.) if cr else np.ones(10)
        add('day', i, C, H, L, 1, a, sd * np.sqrt(u[0])); add('10d', i, C, H, L, 10, a * np.sqrt(10), sd * np.sqrt(u.sum()))
    if cr: x = h.tz_convert('UTC'); g = x.groupby(x.index.floor('4h'))
    else: m = h.index.hour * 60 + h.index.minute; h = h[(m >= 570) & (m < 960)]; m = h.index.hour * 60 + h.index.minute; g = h.groupby(h.index.normalize() + pd.to_timedelta(np.where(m < 810, 570, 810), unit='m'))
    C, H, L = g.close.last(), g.high.max().values, g.low.min().values; ix = C.index; C = C.values; R = np.diff(np.log(C)); half = np.interp(810, W.CX, W.CY); full = np.interp(960, W.CX, W.CY)
    for i in range(45, len(C)):
        j = np.searchsorted(dd, ix[i].toordinal())
        if j < 200: continue
        pm = not cr and ix[i].hour >= 13; u = (W.WK if ix[i].dayofweek > 4 else 1) / 6 if cr else full - half if pm else 1 - full + half
        add('4h coin' if cr else '4h afternoon' if pm else '4h morning', i, C, H, L, 1, np.std(R[i - 41:i - 1]), W.day_size(r[:j]) * np.sqrt(u))
    return out

if __name__ == '__main__':
    d = sys.argv[1]; os.makedirs(d, exist_ok=True)
    with cf.ThreadPoolExecutor(6) as ex: list(ex.map(get, [(s, k, d) for s in W.SYMS for k in SRC]))
    with cf.ProcessPoolExecutor() as ex: T = pd.DataFrame([z for y in ex.map(run, [(s, d) for s in W.SYMS]) for z in y], columns='s cr kind ratio up dn old new'.split())
    T = T[(T.new > 0) & (T.old > 0)]; T['k4'] = T.kind.where(~T.kind.isin(['4h morning', '4h afternoon']), '4h stock'); res = {}
    for col in ('kind', 'k4'):
        for (cr, k), g in T.groupby(['cr', col]):
            ku, kd = (QU[int(cr)], QD[int(cr)]) if k == '10d' else (K, K); lo, hi = g.ratio.quantile([.1, .9])
            f = lambda q, z: dict(up=[round(100 * float((q.up > v * q[z]).mean()), 1) for v in ku], dn=[round(100 * float((q.dn > v * q[z]).mean()), 1) for v in kd])
            res[f"{'coins' if cr else 'stocks'} {k}"] = dict(n=len(g), old=f(g, 'old'), new=f(g, 'new'), after_wild_weeks=dict(old=f(g[g.ratio > hi], 'old'), new=f(g[g.ratio > hi], 'new')), after_calm_weeks=dict(old=f(g[g.ratio < lo], 'old'), new=f(g[g.ratio < lo], 'new')))
    json.dump(res, open(os.path.join(W.HERE, 'levels_backtest.json'), 'w'), indent=1); [print(k, json.dumps(v)) for k, v in res.items()]
