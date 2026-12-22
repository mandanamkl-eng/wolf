# -*- coding: utf-8 -*-
"""Re-test of the rare, high-win rules (22 Dec 2026, owner: "they win over 80% but rarely signal; they must be in the app"). Same method as retest_dip.py:
signal at the close, buy at the NEXT open, gaps fill at the open, costs taken off, results shown also when they are below the old claim.
  python retest_rare.py CACHE_DIR      (prices are downloaded once into CACHE_DIR)  ->  retest_rare.json
"events" = separate bursts of signals (a new one starts after 10 calendar days without a signal). Trades inside one burst rise and fall together, so the
number of events, not the number of trades, says how much is really known."""
import concurrent.futures as cf, datetime as dt, json, os, sys
import numpy as np, pandas as pd
import checks as CK, retest_dip as RD
HERE = os.path.dirname(os.path.abspath(__file__)); START = '2005-01-01'
FUNDS = ['QQQ', 'SPY', 'SMH', 'XLK']


def rsi(c, n):
    x = c.diff(); u = x.clip(lower=0).ewm(alpha=1 / n, adjust=False).mean(); d = (-x.clip(upper=0)).ewm(alpha=1 / n, adjust=False).mean(); return 100 - 100 / (1 + u / d)


def load(cache, t):
    d = pd.read_csv(os.path.join(cache, t.replace('/', '-') + '.csv'), index_col=0); return d[~d.index.duplicated()]


def swing(D, o, h, l, c, sig, atr, st, mx=5):
    """No stop. Target = entry + half a normal day's range of the signal day; out at the close of day 5."""
    out, i, n = [], st, len(c)
    while i < n - mx:
        if not sig[i]: i += 1; continue
        e = o[i + 1]; tp = e + .5 * atr[i]; q = i + 1; x = None
        for q in range(i + 1, i + 1 + mx):
            if q > i + 1 and o[q] >= tp: x = o[q]
            elif h[q] >= tp: x = tp
            elif q == i + mx: x = c[q]
            if x: break
        out.append((D[i + 1], 100 * (x / e - 1))); i = q + 1
    return out


def ladder(D, o, h, l, c, st, mx=120):
    """Limit orders 8 / 15 / 22% under the 20-day high of the evening before, one third each. Levels stay fixed after the first fill. All sold at +8% over the
    average price (never on the day of a purchase: daily bars do not show the order of the prices), or at the close after 120 days. No stop."""
    hi = pd.Series(c).rolling(20).max().values; out, i, n = [], st, len(c)
    while i < n - 1:
        lv = [hi[i] * (1 - x) for x in (.08, .15, .22)]
        if not l[i + 1] <= lv[0]: i += 1; continue
        f, q0, x = [], i + 1, None
        for q in range(q0, min(n, q0 + mx)):
            if f:
                tp = np.mean(f) * 1.08
                if o[q] >= tp: x = o[q]
                elif h[q] >= tp and not (len(f) < 3 and l[q] <= lv[len(f)]): x = tp
                if x: break
            while len(f) < 3 and l[q] <= lv[len(f)]: f.append(min(o[q], lv[len(f)]))
            if q == q0 + mx - 1: x = c[q]
        if x is None: break
        out.append((D[q0], 100 * (x / np.mean(f) - 1))); i = q
    return out


def wolf90(D, o, c, st):
    """Same steps as elcaro.tps: 1/2/3/4 parts on every lower close, sold when RSI(2) > 70, here filled at the NEXT open."""
    cs = pd.Series(c); r = rsi(cs, 2).values; ma = cs.rolling(200).mean().values; out, i, n = [], st, len(c)
    while i < n - 1:
        if not (r[i] < 25 and c[i] > ma[i]): i += 1; continue
        b = [(1, o[i + 1])]; last = c[i]; j = i + 1; x = None
        while j < n - 1:
            if r[j] > 70: x = o[j + 1]; break
            if len(b) < 4 and c[j] < last: b.append((len(b) + 1, o[j + 1])); last = c[j]
            j += 1
        if x is None: break
        w = sum(a for a, _ in b); out.append((D[i + 1], 100 * sum(a * (x / p - 1) for a, p in b) / w)); i = j + 1
    return out


def events(days, gap=10):
    out, last = {}, None
    k = -1
    for d in sorted(set(days)):
        x = dt.date.fromisoformat(d); k += last is None or (x - last).days > gap; out[d] = k; last = x
    return out


def summary(x, rng):
    if not len(x): return None
    x = x.assign(e=x['d'].map(events(x['d']))); o = dict(n=int(len(x)), days=int(x['d'].nunique()), events=int(x['e'].nunique()), first=x['d'].min(), last=x['d'].max(), median=round(float(x['r'].median() - .2), 1))
    for k, c in (('02', .2), ('05', .5), ('10', 1.)): r = x['r'] - c; o['win' + k] = round(100 * float((r > 0).mean()), 1); o['avg' + k] = round(float(r.mean()), 2)
    x = x.assign(r=x['r'] - .2); o['worst'] = round(float(x['r'].min()), 1); w = x['r'] > 0; o['avg_win'] = round(float(x['r'][w].mean()), 1); o['avg_loss'] = round(float(x['r'][~w].mean()), 1) if (~w).any() else None
    if o['events'] < 20 and o['days'] > 200: o['events'] = None; x['e'] = x['d'].str[:7]   # signals almost every week: no separate bursts, so whole months are re-drawn
    g = x.groupby('e')['r'].agg(['sum', 'size', 'mean', lambda s: (s > 0).sum()]).values; o['events_up'] = int((g[:, 2] > 0).sum()) if o['events'] else None; s = g[rng.integers(0, len(g), (4000, len(g)))].sum(axis=1)
    o['avg_range'] = [round(float(v), 2) for v in np.percentile(s[:, 0] / s[:, 1], [2.5, 97.5])]; o['win_range'] = [round(100 * float(v), 1) for v in np.percentile(s[:, 3] / s[:, 1], [2.5, 97.5])]
    for k, m in (('before_2018', x['d'] < '2018'), ('from_2018', x['d'] >= '2018')): o[k] = dict(n=int(m.sum()), win=round(100 * float((x['r'][m] > 0).mean()), 1), avg=round(float(x['r'][m].mean()), 2)) if m.any() else None
    y = x.groupby(x['d'].str[:4])['r'].agg(['size', 'mean', lambda s: 100 * (s > 0).mean()]); o['years'] = {k: dict(n=int(v.iloc[0]), avg=round(float(v.iloc[1]), 1), win=round(v.iloc[2])) for k, v in y.iterrows()}
    return o


def main(cache):
    os.makedirs(cache, exist_ok=True); uni = [x.strip() for x in open(os.path.join(HERE, 'universe.txt')) if x.strip() and not x.startswith('#')]; names = sorted(set(uni) | set(FUNDS) | {'^VIX'})
    with cf.ThreadPoolExecutor(6) as ex: got = dict(zip(names, ex.map(lambda t: RD.fetch(t, cache), names)))
    Q, S, V = (load(cache, t) for t in ('QQQ', 'SPY', '^VIX')); q1 = 100 * Q['close'].pct_change(); T = {k: [] for k in ('panic', 'swing', 'ladder', 'quick2', 'intense', 'w90', 'panic_any', 'ladder_any')}; used = 0
    for t in uni:
        if not got[t] or t in FUNDS: continue
        d = load(cache, t)
        if len(d) < 260: continue
        used += 1; D = list(d.index); o, h, l, c = (d[x].values for x in ('open', 'high', 'low', 'close')); C = d['close']; st = max(252, int(np.searchsorted(d.index.values, START)))
        vix = V['close'].reindex(d.index).ffill(); ret = 100 * C.pct_change(); prev = C.shift(1)
        pan = ((q1.reindex(d.index) <= -3) & (ret <= -8) & (C / C.rolling(252).max() - 1 <= -.35)).values
        def sim(k, sig, r):
            by, sl, _, _ = CK.simulate(D, o, h, l, c, sig, dict(cost=0., **r), st); T[k].extend((t, b['d'], s['r']) for b, s in zip(by, sl))
        sim('panic', pan, dict(tgt=.15, stop=None, mx=30)); sim('panic_any', np.ones(len(c), bool), dict(tgt=.15, stop=None, mx=30))
        sim('ladder_any', np.ones(len(c), bool), dict(tgt=.08, stop=None, mx=120))   # comparison: same target and time, bought on any day
        sim('quick2', RD.signals(d, .92)[0], dict(tgt=.02, stop=.10, mx=10))
        atr = pd.concat([d['high'] - d['low'], (d['high'] - prev).abs(), (d['low'] - prev).abs()], axis=1).max(axis=1).rolling(14).mean().values
        T['swing'] += [(t, a, b) for a, b in swing(D, o, h, l, c, ((vix >= 20) & (rsi(C, 2) < 5)).values, atr, st)]
        T['ladder'] += [(t, a, b) for a, b in ladder(D, o, h, l, c, st)]
    for t in FUNDS:
        d = load(cache, t); T['w90'] += [(t, a, b) for a, b in wolf90(list(d.index), d['open'].values, d['close'].values, max(201, int(np.searchsorted(d.index.values, START))))]
    # INTENSE BUY (m4.py): crash in SPY -> QQQ; sold when RSI(14) of SPY > 60 in profit, or after 60 days
    d = Q.loc[Q.index.isin(S.index)]; s = S['close'].reindex(d.index); r14 = rsi(s, 14).values; sg = ((s <= .9 * s.rolling(252).max()) & (r14 < 30) & (V['close'].reindex(d.index).ffill() > 30)).values
    D, o, c = list(d.index), d['open'].values, d['close'].values; i, n = int(np.searchsorted(d.index.values, START)), len(d)
    while i < n - 1:
        if not sg[i]: i += 1; continue
        e = o[i + 1]; q = i + 1
        while q < n - 1 and not ((r14[q] > 60 and c[q] > e) or q - i >= 60): q += 1
        if q >= n - 1: break
        T['intense'].append(('QQQ', D[i + 1], 100 * (o[q + 1] / e - 1))); i = q + 1
    rng = np.random.default_rng(20261222); T = {k: pd.DataFrame(v, columns=['t', 'd', 'r']) for k, v in T.items()}
    res = dict(made=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), data='Yahoo daily, adjusted for splits and dividends', start=START, last=str(Q.index[-1]), stocks=used, cost='0.2 / 0.5 / 1.0% per finished trade',
               limits=['only companies that still exist today: the ones that never came back are missing, which flatters rules without a stop', 'trades of one market fall move together'], rules={k: summary(v, rng) for k, v in T.items()})
    res['rules']['w90_by_fund'] = {t: summary(g, rng) for t, g in T['w90'].groupby('t')}
    for v in res['rules']['w90_by_fund'].values(): v.pop('years')
    [res['rules'][k].pop('years') for k in ('panic_any', 'ladder_any')]; res['intense_trades'] = [[a, round(b - .2, 1)] for a, b in zip(T['intense']['d'], T['intense']['r'])]
    json.dump(res, open(os.path.join(HERE, 'retest_rare.json'), 'w'), indent=1); return res, T


if __name__ == '__main__':
    r, _ = main(sys.argv[1])
    for k, v in r['rules'].items():
        for kk, x in (v.items() if k == 'w90_by_fund' else [(k, v)]): print(kk, {a: b for a, b in x.items() if a != 'years'})
    print({k: v for k, v in r['rules']['panic']['years'].items()}, r['intense_trades'], r['stocks'], r['last'])
