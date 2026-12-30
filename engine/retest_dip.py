# -*- coding: utf-8 -*-
"""Reproducible re-test of the TODAY LIST rule (22 Dec 2026). The old published numbers bought at the same close that gave the signal; this uses the rule code of the
app (checks.simulate): signal at the close, buy at the NEXT open, a gap through the stop fills at the open, stop first when both levels are touched on one day.
  python retest_dip.py CACHE_DIR            downloads daily prices (Yahoo, adjusted) once into CACHE_DIR, then writes retest_dip.json
Known limits, also in the result file: only companies that exist and are in the list today (delisted ones are missing, so real results were probably worse);
the popular list was picked today; trades of the same month move together, so the range comes from re-drawing whole months, not single trades."""
import concurrent.futures as cf, datetime as dt, hashlib, json, os, sys, time, urllib.request
import numpy as np, pandas as pd
import checks as CK
HERE = os.path.dirname(os.path.abspath(__file__)); START, SPLIT = '2005-01-01', '2018-01-01'
RULES = {'all': dict(drop=.92, tgt=.03, stop=.10, mx=10, cost=0.0), 'popular': dict(drop=.90, tgt=.05, stop=.12, mx=15, cost=0.0)}   # cost is taken off afterwards, so several cost levels use the same trades


def fetch(t, cache):
    f = os.path.join(cache, t.replace('/', '-') + '.csv')
    if os.path.exists(f): return True
    u = f'https://query1.finance.yahoo.com/v8/finance/chart/{t}?period1=1041379200&period2={int(time.time())}&interval=1d&events=div,splits'
    for k in range(4):
        try:
            r = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30))['chart']['result'][0]
            q = r['indicators']['quote'][0]; d = pd.DataFrame({x: q[x] for x in ('open', 'high', 'low', 'close')}, index=pd.to_datetime(r['timestamp'], unit='s').date)
            a = np.array(r['indicators']['adjclose'][0]['adjclose'], float); m = a / d['close'].values.astype(float)
            d = d.astype(float).mul(m, axis=0).dropna(); d[(d > 0).all(axis=1)].to_csv(f); return True
        except Exception as e:
            if getattr(e, 'code', 0) == 404: return False
            time.sleep(2 + 3 * k)
    return False


def signals(d, drop):
    c = d['close']; ma = c.rolling(200).mean(); hi = c.rolling(20).max().shift(1); x = c.diff()
    up = x.clip(lower=0).ewm(alpha=.5, adjust=False).mean(); dn = (-x.clip(upper=0)).ewm(alpha=.5, adjust=False).mean(); rsi = 100 - 100 / (1 + up / dn)
    return ((c > ma) & (c <= drop * hi) & (rsi < 10)).values, (c > ma).values


def old_fill(o, h, l, c, sig, r, start):
    """The way the old numbers were made: buy at the signal close, exits at the exact level."""
    out, i, n = [], start, len(c)
    while i < n - 1:
        if not sig[i]: i += 1; continue
        e = c[i]; res = None
        for q in range(i + 1, min(n, i + 1 + r['mx'])):
            if l[q] <= e * (1 - r['stop']): res = (q, -r['stop'])
            elif h[q] >= e * (1 + r['tgt']): res = (q, r['tgt'])
            elif q == i + r['mx']: res = (q, c[q] / e - 1)
            if res: break
        if res is None: break
        out.append((i, 100 * res[1])); i = res[0] + 1
    return out


def summary(tr, cost, rng=None):
    if not len(tr): return None
    r = tr['r'].values - 100 * cost; o = dict(n=int(len(r)), win=round(100 * float((r > 0).mean()), 1), avg=round(float(r.mean()), 2), worst=round(float(r.min()), 1))
    if rng is not None:
        g = pd.DataFrame(dict(m=tr['d'].str[:7].values, r=r, w=(r > 0) * 1.)).groupby('m').agg(s=('r', 'sum'), w=('w', 'sum'), n=('r', 'size')).values
        k = rng.integers(0, len(g), (4000, len(g))); s = g[k].sum(axis=1); o['months'] = int(len(g))
        o['avg_range'] = [round(float(v), 2) for v in np.percentile(s[:, 0] / s[:, 2], [2.5, 97.5])]; o['win_range'] = [round(100 * float(v), 1) for v in np.percentile(s[:, 1] / s[:, 2], [2.5, 97.5])]
    return o


def main(cache):
    os.makedirs(cache, exist_ok=True); uni = [x.strip() for x in open(os.path.join(HERE, 'universe.txt')) if x.strip() and not x.startswith('#')]; pop = json.load(open(os.path.join(HERE, 'popular.json')))
    names = sorted(set(uni) | set(pop))
    with cf.ThreadPoolExecutor(6) as ex: got = dict(zip(names, ex.map(lambda t: fetch(t, cache), names)))
    T = {k: [] for k in ('all', 'popular', 'all_old', 'any')}; used, last = 0, ''
    for t in names:
        if not got[t]: continue
        d = pd.read_csv(os.path.join(cache, t.replace('/', '-') + '.csv'), index_col=0); d = d[~d.index.duplicated()]
        if len(d) < 260: continue
        used += 1; last = max(last, d.index[-1]); D = list(d.index); o, h, l, c = (d[x].values for x in ('open', 'high', 'low', 'close')); st = max(200, int(np.searchsorted(d.index.values, START)))
        for k, r in RULES.items():
            if t not in (uni if k == 'all' else pop): continue
            sg, trend = signals(d, r['drop']); by, sl, _, _ = CK.simulate(D, o, h, l, c, sg, r, st); T[k] += [(t, b['d'], s['r']) for b, s in zip(by, sl)]
            if k == 'all':
                T['all_old'] += [(t, D[i], x) for i, x in old_fill(o, h, l, c, sg, r, st)]
                by, sl, _, _ = CK.simulate(D, o, h, l, c, trend, r, st); T['any'] += [(t, b['d'], s['r']) for b, s in zip(by, sl)]   # comparison: same exits, same stocks, no dip needed
    rng = np.random.default_rng(20261222); T = {k: pd.DataFrame(v, columns=['t', 'd', 'r']) for k, v in T.items()}; sha = lambda f: hashlib.sha256(open(os.path.join(HERE, f), 'rb').read()).hexdigest()[:12]
    res = dict(made=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), data='Yahoo daily, adjusted for splits and dividends', first=START, last=str(last), asked=len(names), used=used, missing=[t for t in names if not got[t]],
               code={f: sha(f) for f in ('checks.py', 'retest_dip.py', 'universe.txt', 'popular.json')}, limits=['only companies in the list today, delisted ones are missing', 'the popular list was picked today', 'trades of the same month move together'], rules={})
    for k, x in T.items():
        a, b = x[x['d'] < SPLIT], x[x['d'] >= SPLIT]
        res['rules'][k] = dict(cost_02=summary(x, .002, rng if k != 'any' else None), cost_05=summary(x, .005), cost_10=summary(x, .01), before_2018=summary(a, .002), from_2018=summary(b, .002), years={y: summary(g, .002) for y, g in x.groupby(x['d'].str[:4])} if k in RULES else None)
    json.dump(res, open(os.path.join(HERE, 'retest_dip.json'), 'w'), indent=1); print(json.dumps({k: {q: v[q] for q in v if q != 'years'} for k, v in res['rules'].items()}, indent=1)); print(used, 'of', len(names), 'last', last)


if __name__ == '__main__': main(sys.argv[1])
