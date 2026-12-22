# -*- coding: utf-8 -*-
"""Re-test of the 1-year / 3-year "below real value" numbers and of the crypto rule on the Invest page (22 Dec 2026).
  python retest_value.py CACHE_DIR      (downloads once: Yahoo daily prices with splits, SEC yearly earnings per share)  ->  retest_value.json
Value = the formula of analyze.py (Graham ch.11 and the stock's own P/E, half each), worked out on every month-end with ONLY the yearly reports that were filed by
that day, as they were filed, corrected for later splits. Bought at the next open, 0.2% cost. The bond yield in the formula is the app's fixed 5.3.
Months overlap: a purchase every month with a 1-year result is the same year counted 12 times. So the range is made by re-drawing whole start years."""
import concurrent.futures as cf, datetime as dt, json, os, sys, time, urllib.request
import numpy as np, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__)); BOND, COST = 5.3, .2; FORMS = ('10-K', '10-K/A', '20-F', '20-F/A', '40-F', '10-KT')
COINS = 'BTC ETH XRP LTC BCH ADA DOGE BNB LINK XLM TRX ETC EOS XMR DASH NEO ZEC SOL AVAX DOT'.split()


def get(u, ua, n=4):
    for k in range(n):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': ua}), timeout=30))
        except Exception as e:
            if getattr(e, 'code', 0) == 404: return None
            time.sleep(2 + 3 * k)
    return None


def prices(t, cache):
    f = os.path.join(cache, 'px_' + t + '.json')
    if not os.path.exists(f):
        j = get(f'https://query1.finance.yahoo.com/v8/finance/chart/{t}?period1=1104537600&period2={int(time.time())}&interval=1d&events=div,splits', 'Mozilla/5.0')
        try: r = j['chart']['result'][0]; q = r['indicators']['quote'][0]; json.dump(dict(ts=r['timestamp'], o=q['open'], c=q['close'], a=r['indicators']['adjclose'][0]['adjclose'], sp=[[int(k), v['numerator'] / v['denominator']] for k, v in (r.get('events', {}).get('splits') or {}).items()]), open(f, 'w'))
        except Exception: return None
    d = json.load(open(f)); x = pd.DataFrame(dict(o=d['o'], c=d['c'], a=d['a']), index=pd.to_datetime(d['ts'], unit='s').normalize()).astype(float).dropna(); x = x[(x > 0).all(axis=1)]
    return x[~x.index.duplicated()], [(pd.Timestamp(k, unit='s').normalize(), v) for k, v in d['sp'] if v > 0]


def reports(cik, cache):
    f = os.path.join(cache, f'eps_{cik}.json')
    if not os.path.exists(f):
        rows = []
        for tag in ('EarningsPerShareDiluted', 'EarningsPerShareBasic'):
            j = get(f'https://data.sec.gov/api/xbrl/companyconcept/CIK{cik}/us-gaap/{tag}.json', 'research client'); time.sleep(.25)
            for u in ((j or {}).get('units') or {}).values():
                rows += [(r['end'], r['filed'], r['val']) for r in u if r.get('form') in FORMS and r.get('start') and 300 <= (dt.date.fromisoformat(r['end']) - dt.date.fromisoformat(r['start'])).days <= 380]
            if rows: break
        json.dump(rows, open(f, 'w'))
    return json.load(open(f))


def value(eps, m):
    """eps: [(year, eps)] known on the day, oldest first; m: month-end prices up to the day. Same steps as analyze.py, section 3."""
    if len(eps) < 4: return None
    v = [e for _, e in eps]; pos = [e for e in v if e > 0]; E = dict(eps)
    def pe():
        r = [p / E[y] for d, p in m.items() for y in (d.year - 1 if d.month >= 4 else d.year - 2,) if E.get(y, 0) > 0]; return float(np.median(r)) if len(r) >= 12 else None
    if len(pos) >= 2 and v[-1] > 0:
        g = ((v[-1] / pos[0]) ** (1 / max(1, len(v) - 1)) - 1) * 100; a = float(np.mean([e for e in v[-3:] if e > 0])) * (8.5 + 2 * min(max(g, 0), 15)) * 4.4 / BOND; k = pe(); return a if k is None else .5 * a + .5 * v[-1] * min(k, 35)
    if len(v) >= 7 and sum(e > 0 for e in v[-10:]) >= 7:
        e7 = float(np.mean(v[-7:])); return .5 * e7 * 8.5 * 4.4 / BOND + .5 * e7 * min(pe() or 12., 15) if e7 > 0 else None
    return None


def stock(t, cik, cache, spy):
    p = prices(t, cache)
    if p is None or len(p[0]) < 400: return []
    x, sp = p; R = reports(cik, cache)
    if not R: return []
    R = [(int(e[:4]) if int(e[5:7]) >= 2 else int(e[:4]) - 1, pd.Timestamp(e), pd.Timestamp(f), v / np.prod([r for d, r in sp if d > pd.Timestamp(f)] or [1.])) for e, f, v in R]
    m = x['c'].resample('ME').last().dropna(); I = x.index; out = []; f = x['a'] / x['c']; ao = (x['o'] * f).values; ac = x['a'].values
    for i, (d, px) in enumerate(m.items()):
        if d.year < 2010: continue
        K = {}
        for y, e, fl, v in R:
            if fl < d and (y not in K or fl >= K[y][0]): K[y] = (fl, v, e)
        ys = sorted(K)[-10:]
        if not ys or (d - K[ys[-1]][2]).days > 550: continue
        V = value([(y, K[y][1]) for y in ys], m.iloc[:i + 1]); j = I.searchsorted(d, side='right')
        if not V or V <= 0 or j >= len(I) or (I[j] - d).days > 7: continue
        r = lambda n: 100 * (ac[j + n] / ao[j] - 1) - COST if j + n < len(I) else np.nan
        def s(n):
            if j + n >= len(I): return np.nan
            a, b = spy.index.searchsorted(I[j]), spy.index.searchsorted(I[j + n]); return 100 * (spy['a'].iloc[b] / (spy['o'].iloc[a] * spy['a'].iloc[a] / spy['c'].iloc[a]) - 1) if b < len(spy) else np.nan
        out.append((t, str(d)[:7], px / V, r(252), r(756), s(252), s(756)))
    return out


def summ(q, base, rng):
    o = {}
    for n, k, b in ((1, 'r1', 's1'), (3, 'r3', 's3')):
        a = q.dropna(subset=[k]); B = base.dropna(subset=[k])
        if not len(a): continue
        g = a.groupby(a.m.str[:4])[k].agg(['sum', 'size']); h = B.groupby(B.m.str[:4])[k].agg(['sum', 'size']).reindex(g.index); idx = rng.integers(0, len(g), (4000, len(g)))
        ex = g['sum'].values[idx].sum(1) / g['size'].values[idx].sum(1) - h['sum'].values[idx].sum(1) / h['size'].values[idx].sum(1)
        o[f'{n}y'] = dict(n=len(a), stocks=int(a.t.nunique()), start_years=len(g), median=round(a[k].median(), 1), mean=round(a[k].mean(), 1), win=round(100 * (a[k] > 0).mean(), 1), beat_index=round(100 * (a[k] > a[b]).mean(), 1), index_median=round(a[b].median(), 1), index_mean=round(a[b].mean(), 1),
                          more_than_any_stock=round(a[k].mean() - B[k].mean(), 1), more_range=[round(float(v), 1) for v in np.percentile(ex, [2.5, 97.5])])
    return o


def coins(cache):
    S = []; used = []
    for t in COINS:
        p = prices(t + '-USD', cache)
        if p is None or len(p[0]) < 500: continue
        x = p[0]; used.append(t); c = x['c']; w = c.resample('W').last().dropna(); ma = w.rolling(200).mean(); top = c.cummax(); at = pd.Series(np.where(c >= top, c.index.values, np.datetime64('NaT')), index=c.index).ffill()
        for d in c.resample('ME').last().dropna().index:
            j = c.index.searchsorted(d, side='right')
            if j >= len(c) or j < 200: continue
            y = c.index[j - 1]; v = ma[ma.index <= d]; v = v.iloc[-1] if len(v) else np.nan; dd = c.iloc[j - 1] / top.iloc[j - 1] - 1; r = lambda n: 100 * (c.iloc[j + n] / x['o'].iloc[j] - 1) - COST if j + n < len(c) else np.nan
            S.append((t, str(d)[:7], bool(c.iloc[j - 1] < v and dd <= -.5), bool(dd <= -.6 and (y - at.iloc[j - 1]).days >= 365), r(365), r(730)))
    S = pd.DataFrame(S, columns=['t', 'm', 'wk200', 'late60', 'r1', 'r2']); S['all'] = True; out = dict(coins=used)
    for k in ('wk200', 'late60', 'all'):
        q = S[S[k]].copy(); o = {}
        first = []   # one signal for each coin and fall: a new one only a year after the last
        for t, g in q.groupby('t'):
            last = None
            for i, m in zip(g.index, pd.PeriodIndex(g.m, freq='M')):
                if last is None or (m - last).n >= 12: first.append(i); last = m
        for name, z in (('every_month', q), ('first_only', q.loc[first])):
            o[name] = {n: dict(n=int(z[c].notna().sum()), coins=int(z.dropna(subset=[c]).t.nunique()), median=round(z[c].median(), 0), mean=round(z[c].mean(), 0), win=round(100 * (z[c].dropna() > 0).mean(), 0)) for n, c in (('1y', 'r1'), ('2y', 'r2'))}
        o['2y_by_start_year'] = {y: [len(g), round(g.median(), 0), round(100 * (g > 0).mean(), 0)] for y, g in q.dropna(subset=['r2']).groupby(q.m.str[:4])['r2']}; out[k] = o
    return out


def main(cache):
    os.makedirs(cache, exist_ok=True); rng = np.random.default_rng(1); uni = [x.strip() for x in open(os.path.join(HERE, 'universe.txt')) if x.strip() and not x.startswith('#')]; cik = json.load(open(os.path.join(HERE, 'cik.json'))); spy = prices('SPY', cache)[0]
    todo = [(t, cik[t.replace('.', '-')][0]) for t in uni if t.replace('.', '-') in cik]
    with cf.ThreadPoolExecutor(5) as ex: list(ex.map(lambda a: (prices(a[0], cache), reports(a[1], cache)) and None, todo))
    rows = [r for t, c in todo for r in stock(t, c, cache, spy)]; D = pd.DataFrame(rows, columns=['t', 'm', 'pv', 'r1', 'r3', 's1', 's3'])
    res = dict(made=str(dt.date.today()), stocks=int(D.t.nunique()), months=[D.m.min(), D.m.max()], cost_pct=COST, limits=['only companies that exist today', 'months overlap, see start_years', 'bond yield fixed at 5.3 as in the app'])
    res['invest'] = {k: summ(D[f(D.pv)], D, rng) for k, f in (('bargain<=0.75V', lambda v: v <= .75), ('step1<=0.90V', lambda v: v <= .9), ('step3<=0.67V', lambda v: v <= .67), ('expensive>1.35V', lambda v: v > 1.35), ('all_months', lambda v: v > 0))}
    B = D[D.pv <= .75].dropna(subset=['r1']); A = D.dropna(subset=['r1']); res['bargain_1y_by_year'] = {y: [len(g), round(g.r1.mean(), 1), round(A[A.m.str[:4] == y].r1.mean(), 1), round(g.s1.mean(), 1)] for y, g in B.groupby(B.m.str[:4])}
    res['crypto'] = coins(cache); json.dump(res, open(os.path.join(HERE, 'retest_value.json'), 'w'), indent=1); print(json.dumps(res, indent=0)[:9000])


if __name__ == '__main__': main(sys.argv[1])
