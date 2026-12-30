# -*- coding: utf-8 -*-
"""What a stock or coin did in the 2 weeks after "times like now" (owner, 22 Dec 2026: "show how it behaved last year at this time, or when VIX and SPY stood
like this, or near Christmas and New Year").   python past_times.py CACHE_DIR  ->  ../trade/past/SYM.json and past_times.json (the honesty check)
Three ways to say "like now", all from daily closes since 2005:
  s  the same days of the year, one result for each earlier year (73 slots of 5 calendar days)
  m  the market: VIX band x S&P 500 over/under its 200-day average x S&P 500 last 5 days
  c  its own cycle: Cycle Line on the day chart, sigma band x rising/falling
2 weeks = 10 trading days (coins: 14 days), from close to close, dividends in, no costs. In m and c a new time is counted only after the 2 weeks of the last one are
over, so the times do not overlap. x = last close before 24 December to the second trading day of January."""
import concurrent.futures as cf, datetime as dt, json, os, re, shutil, sys
import numpy as np, pandas as pd
import retest_value as RV
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'trade', 'past'); Y0 = 2005; NOW = pd.Timestamp(dt.date.today())
VB, MB, ZB = [13, 16, 20, 25, 35], [-1, 1], [-2, -1, 1, 2]   # edges; the app uses the same (PT in index.html)
# Yahoo gives some coins another ticker: plain ARB-USD is a different, older coin (0.0006 dollars since 2017, Arbitrum is 0.11 since 2023)
YH = {'ARB': 'ARB11841-USD', 'SUI': 'SUI20947-USD', 'UNI': 'UNI7083-USD', 'TAO': 'TAO22974-USD', 'APT': 'APT21794-USD', 'POL': 'POL28321-USD', 'HYPE': 'HYPE32196-USD'}
# before these days Yahoo's ticker held another coin or no real price (TIA 0.007 to 7,149 dollars, OP 0.0004), and CHRD held the shares of Oasis Petroleum that became worthless
START = {'TIA': '2025-03-10', 'OP': '2022-10-07', 'TAO': '2023-03-07', 'CHRD': '2020-11-20'}
ROUNDED = {'SHIB', 'PEPE'}   # Yahoo rounds these prices to 0.000001: a move of 15% can look like 0%, so no past is shown
OTHER = {'VIX': '^VIX', 'US10Y': '^TNX', 'DXY': 'DX-Y.NYB', 'OIL': 'CL=F'}
KER = [float(v) for v in re.search(r'const KER=\[([^\]]+)\]', open(os.path.join(HERE, '..', 'trade', 'index.html'), encoding='utf-8').read()).group(1).split(',')]


def cycle(c):
    d = np.diff(c, prepend=c[0]); v = np.convolve(d, KER)[:len(c)]; v[:50] = np.nan; s = pd.Series(v); z = (s / s.rolling(100).std(ddof=0)).values; up = np.r_[False, v[1:] > v[:-1]]
    return np.where(np.isfinite(z), np.digitize(z, ZB) * 2 + up, -1), z, up


def market(spy, vix):
    c = spy['a']; v = vix['c'].reindex(c.index, method='ffill', limit=3).values; m5 = 100 * (c / c.shift(5) - 1).values; ma = c.rolling(200).mean().values; ok = np.isfinite(v) & np.isfinite(m5) & np.isfinite(ma)
    return pd.Series(np.where(ok, np.digitize(np.nan_to_num(v), VB) * 6 + (c.values > ma) * 3 + np.digitize(np.nan_to_num(m5), MB), -1), index=c.index)


def cells(st, r, idx, h, k):
    """[times, went up, median, 10th and 90th percentile, last three as [day, result]] for each state"""
    out, pick = [], []
    for s in range(k):
        t, last = [], -10 ** 9
        for i in np.flatnonzero((st == s) & np.isfinite(r)):
            if i - last >= h: t.append(i); last = i
        pick.append(t); v = r[t]; n = len(t); q = lambda p: int(round(10 * np.percentile(v, p)))
        out.append([n, int((v > 0).sum()), q(50), q(10), q(90), [[str(idx[i])[:10], int(round(10 * r[i]))] for i in t[-3:]]] if n else 0)
    return out, pick


def one(t, x, mk, coin, unit):
    h = 14 if coin else 10; p = x['a']; idx = p.index; v = p.values; f = np.full(len(v), np.nan)
    if len(v) < 260: return None
    f[:-h] = (v[h:] - v[:-h]) * 100 if unit == 'pt' else 100 * (v[h:] / v[:-h] - 1)
    st, z, up = cycle(x['c'].values); ms = mk.reindex(idx, method='ffill', limit=6).fillna(-1).astype(int).values
    m, pm = cells(ms, f, idx, h, 36); c, pc = cells(st, f, idx, h, 10); b, pb = cells(np.zeros(len(v), int), f, idx, h, 1); s = []
    for k in range(73):
        for y in range(Y0, NOW.year + 1):
            j = idx.searchsorted(pd.Timestamp(y, 1, 1) + pd.Timedelta(days=5 * k), side='right') - 1; s.append(int(round(10 * f[j])) if j >= 0 and j + h < len(v) and (pd.Timestamp(y, 1, 1) + pd.Timedelta(days=5 * k) - idx[j]).days < 7 else None)
    e = []
    for y in range(Y0, NOW.year):
        a = idx.searchsorted(pd.Timestamp(y, 12, 23), side='right') - 1; z2 = idx.searchsorted(pd.Timestamp(y + 1, 1, 1 if not coin else 3)) + (0 if coin else 1)
        g = a >= 0 and z2 < len(v) and (pd.Timestamp(y, 12, 23) - idx[a]).days < 7 and (idx[z2] - idx[a]).days < 25; e.append(int(round(10 * ((v[z2] - v[a]) * 100 if unit == 'pt' else 100 * (v[z2] / v[a] - 1)))) if g else None)
    return dict(t=t, k='c' if coin else 's', from_=str(idx[0])[:10], to=str(idx[-1])[:10], y0=Y0, u=unit, b=b[0], s=s, x=e, m=m, c=c), (f, ms, st, idx, s, h)


def check(R):
    """Does the past say something about the future? Shares from 2005-2017 only, looked at in 2018-2026."""
    o = {}
    for name in ('m', 'c', 's'):
        T = []
        for t, (d, (f, ms, st, idx, s, h)) in R.items():
            yr = idx.year.values; a, b = np.isfinite(f) & (yr < 2018), np.isfinite(f) & (yr >= 2018); A, B = np.flatnonzero(a)[::h], np.flatnonzero(b)[::h]
            if len(A) < 100 or len(B) < 100: continue
            if name == 's':
                S = np.array([np.nan if v is None else v for v in s], float).reshape(73, -1); old, new = S[:, :2018 - Y0], S[:, 2018 - Y0:]
                for k in range(73):
                    q = old[k][np.isfinite(old[k])]; w = new[k][np.isfinite(new[k])]
                    if len(q) >= 10 and len(w): T.append((t, (q > 0).mean(), (f[A] > 0).mean(), (w > 0).sum(), len(w), w.sum() / 10))
            else:
                g = ms if name == 'm' else st
                for k in range(36 if name == 'm' else 10):
                    q, w = f[A][g[A] == k], f[B][g[B] == k]
                    if len(q) >= 10 and len(w): T.append((t, (q > 0).mean(), (f[A] > 0).mean(), (w > 0).sum(), len(w), w.sum()))
        T = pd.DataFrame(T, columns=['t', 'p', 'base', 'up', 'n', 'sum']); e = T.p - T.base; r = {}
        for lab, q in (('often_rose', T[e >= .1]), ('usual', T[e.abs() < .1]), ('often_fell', T[e <= -.1])): r[lab] = dict(times=int(q.n.sum()), rose_later_pct=round(100 * q.up.sum() / max(1, q.n.sum()), 1), avg_later=round(q['sum'].sum() / max(1, q.n.sum()), 2))
        o[name] = r
    return o


def main(cache, only=None):
    uni = [x.strip() for x in open(os.path.join(HERE, 'universe.txt')) if x.strip() and not x.startswith('#')]; sy = [x.strip() for x in open(os.path.join(HERE, '..', 'trade', 'engine', 'symbols.txt')) if x.strip() and x[0] not in '#^']
    coins = [x[:-4] for x in sy if x.endswith('-USD') and x[:-4] not in ROUNDED]; names = sorted((set(uni) | {x for x in sy if not x.endswith('-USD')}) - set(coins)); src = {**{t: t for t in names}, **{t: YH.get(t, t + '-USD') for t in coins}, **OTHER}
    if only: src = {t: v for t, v in src.items() if t in only or t in ('SPY', 'VIX')}
    with cf.ThreadPoolExecutor(6) as ex: P = dict(zip(src, ex.map(lambda t: RV.prices(src[t], cache), src)))
    P = {t: p[0] for t, p in P.items() if p is not None and len(p[0]) >= 260}; end = P['SPY'].index[-1]; live = pd.Timestamp.now('America/New_York'); cut = live.normalize().tz_localize(None) if live.hour < 17 else None   # today's candle is not finished
    if only: cut = pd.Timestamp(json.load(open(os.path.join(OUT, 'market.json')))['to']) + pd.Timedelta(days=1)
    if cut is not None: P = {t: x[x.index < cut] for t, x in P.items()}
    P = {t: x[x.index >= START[t]] if t in START else x for t, x in P.items()}
    mk = market(P['SPY'], P['VIX']); R = {}
    for t, x in P.items():
        q = one(t, x, mk, t in coins, 'pt' if t == 'US10Y' else '%')
        if q: R[t] = q
    if only:   # only these files, up to the same last day as the others
        for t in only:
            if t in R: json.dump(R[t][0], open(os.path.join(OUT, t + '.json'), 'w'), separators=(',', ':'))
        have = sorted(x[:-5] for x in os.listdir(OUT) if x.endswith('.json') and x not in ('list.json', 'market.json')); json.dump(have, open(os.path.join(OUT, 'list.json'), 'w'), separators=(',', ':')); return
    shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
    for t, (d, _) in R.items(): json.dump(d, open(os.path.join(OUT, t + '.json'), 'w'), separators=(',', ':'))
    cnt = lambda a: [sum(v is not None for v in a), sum((v or 0) > 0 for v in a)]; NY = NOW.year + 1 - Y0
    HM = {t: dict(b=R[t][0]['b'][:3], x=cnt(R[t][0]['x']), s=[cnt(R[t][0]['s'][k * NY:(k + 1) * NY - 1]) for k in range(73)], m=[c and c[:3] for c in R[t][0]['m']]) for t in ('SPY', 'QQQ', 'SMH', 'NVDA', 'BTC', 'GLD', 'VIX', 'US10Y', 'DXY', 'OIL') if t in R}   # for Home, one small file
    json.dump(dict(to=R['SPY'][0]['to'], y0=Y0, t=HM), open(os.path.join(OUT, 'market.json'), 'w'), separators=(',', ':'))
    json.dump(sorted(R), open(os.path.join(OUT, 'list.json'), 'w'), separators=(',', ':'))
    k = dict(made=str(dt.date.today()), symbols=len(R), method='shares learned 2005-2017, looked at 2018-2026; often = 10 points or more over or under the usual share of that symbol', check=check(R)); json.dump(k, open(os.path.join(HERE, 'past_times.json'), 'w'), indent=1); print(json.dumps(k, indent=1)); return R, mk


if __name__ == '__main__': main(sys.argv[1], set(sys.argv[2].split(',')) if len(sys.argv) > 2 else None)
