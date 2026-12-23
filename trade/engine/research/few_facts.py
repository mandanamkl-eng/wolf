"""WOLF "the few that matter": which plain facts about a stock changed what followed, 2005 to today, per stock (not index).
Run: python3 few_facts.py d1.pkl out.json      d1.pkl = {symbol: daily OHLCV frame, Yahoo auto-adjusted}, must hold SPY and ^VIX.
The 200-day average is the app's own: EMA 200 of the close (engine ind()).
Point in time: a fact uses only data up to that day's close. What followed is counted from the NEXT open, over 10 trading days:
  ret  = open(t+1) -> open(t+11), per cent (no cost: these are descriptions, not trades)
  up   = share of cases with ret > 0
  drop = share where the low of those 10 days fell 10% or more under open(t+1)
  jump = share where the high of those 10 days rose 10% or more above open(t+1)
Against: every stock-day of the same list and years ("an ordinary day").
Margin of error: calendar QUARTERS are resampled 400 times (days and stocks inside a quarter move together, so rows are not independent).
Many ideas were tried, so the bar is z >= 3.5 in absolute value, and the sign must be the same in 2005-2015 and 2016-today.
Verdict per fact:  matters  = passes that bar on ret, drop or jump AND is big enough (ret differs 0.5 points, or drop/jump is 1.3x or 0.77x)
                   nothing  = the 95% margin lies wholly inside 'too small to care' (ret within 0.5 points, drop and jump within 1.3x, up within 3 of 100)
                   unclear  = neither; shown nowhere.
Second question, "does it say anything new?": most facts that pass only say "this stock is swinging hard (or calmly) right now".
So each fact is also compared with ordinary days of EQUALLY wild stocks (ten groups by the size of the last 20 daily moves; the group edges
come from the whole period). Field 'matched'. A fact whose drop and jump both come within 1.3x of that is tagged same_as_swings.
Known weakness: the list is today's stocks; companies that died are missing, which lifts every average equally-ish (baseline too)."""
import sys, json, pickle, numpy as np, pandas as pd
H = 10; START = '2005-01-01'; SPLIT = '2016-01-01'; ZBAR = 3.5; NB = 400

def load(path):
    D = pickle.load(open(path, 'rb')); spy = D.pop('SPY'); vix = D.pop('^VIX')
    idx = spy.index[spy.index >= '2004-01-01']
    f = lambda k: pd.DataFrame({t: x[k] for t, x in D.items()}).reindex(idx).astype('float64')
    return f('Open'), f('High'), f('Low'), f('Close'), f('Volume'), spy.reindex(idx).astype('float64'), vix['Close'].reindex(idx).astype('float64').ffill()

def rsi(c, n):
    d = c.diff(); u = d.clip(lower=0).ewm(alpha=1 / n, adjust=False).mean(); l = (-d.clip(upper=0)).ewm(alpha=1 / n, adjust=False).mean()
    return 100 - 100 / (1 + u / l)

def facts(O, Hh, L, C, V, spy, vix):
    F = {}; r1 = C.pct_change(fill_method=None); s200 = C.ewm(span=200, adjust=False, min_periods=200).mean(); s50 = C.rolling(50).mean(); d200 = C / s200 - 1
    hi252 = C.rolling(252).max(); off = C / hi252 - 1; R14 = rsi(C, 14); R2 = rsi(C, 2); v20 = V.rolling(20).mean().shift(1)
    vol20 = r1.rolling(20).std(); volrank = vol20.rolling(252).rank(pct=True)
    mk = lambda s: pd.DataFrame(np.repeat(s.values[:, None], C.shape[1], 1), index=C.index, columns=C.columns) & C.notna()
    sc = spy['Close']; s_below = sc < sc.rolling(200).mean()
    F['Price under its 200-day average'] = d200 < 0
    F['Price 20% or more under its 200-day average'] = d200 <= -0.20
    F['Price above its 200-day average'] = d200 > 0
    F['Price 20% or more above its 200-day average'] = d200 >= 0.20
    F['Rose 8% or more today'] = r1 >= 0.08
    F['Fell 8% or more today'] = r1 <= -0.08
    F['30% or more under its one-year high'] = off <= -0.30
    F['New one-year high today'] = (C >= hi252) & hi252.notna()
    F['RSI above 80'] = R14 > 80
    F['RSI above 70'] = R14 > 70
    F['RSI under 30'] = R14 < 30
    F['Two-day RSI under 10'] = R2 < 10
    F['Volume three times normal'] = V >= 3 * v20
    F['Golden cross (50-day crosses above 200-day)'] = (s50 > s200) & (s50.shift(1) <= s200.shift(1))
    F['Death cross (50-day crosses under 200-day)'] = (s50 < s200) & (s50.shift(1) >= s200.shift(1))
    F['Opened 4% or more above yesterday (gap up)'] = O / C.shift(1) - 1 >= 0.04
    F['Opened 4% or more under yesterday (gap down)'] = O / C.shift(1) - 1 <= -0.04
    F['Five down days in a row'] = (r1 < 0).rolling(5).sum() == 5
    F['Five up days in a row'] = (r1 > 0).rolling(5).sum() == 5
    F['Its own swings are in their wildest tenth of the year'] = volrank >= 0.9
    F['Its own swings are in their calmest tenth of the year'] = volrank <= 0.1
    mom = C.shift(21) / C.shift(252) - 1; rk = mom.rank(axis=1, pct=True)
    F['Among the strongest fifth over the past year'] = rk >= 0.8
    F['Among the weakest fifth over the past year'] = rk <= 0.2
    F['Market (S&P 500) under its 200-day average'] = mk(s_below)
    F['Fear index (VIX) at 30 or more'] = mk(vix >= 30)
    F['Fear index jumped 25% or more today'] = mk(vix.pct_change() >= 0.25)
    F['Market fell 2% or more today'] = mk(sc.pct_change() <= -0.02)
    flush = mk((sc > sc.ewm(span=200, adjust=False).mean()) & (sc / sc.shift(5) - 1 < -0.02))
    F['Market Flush (market dips in an uptrend, stock falls hard, still above its 200-day)'] = flush & (C / C.shift(5) - 1 < -0.05) & (r1 < -0.02) & (d200 > 0)
    d = C.index; dom = pd.Series(d.day, d); mon = pd.Series(d.month, d); wd = pd.Series(d.weekday, d)
    last = pd.Series(d.to_period('M'), d); tdl = last.groupby(last.values).cumcount(ascending=False); tdf = last.groupby(last.values).cumcount()
    F['Turn of the month (last day and first three)'] = mk((tdl == 0) | (tdf <= 2))
    third_fri = pd.Series([(x.weekday() == 4 and 15 <= x.day <= 21) for x in d], d); wk = pd.Series(d.to_period('W'), d)
    F['Options expiry week'] = mk(wk.isin(set(wk[third_fri])))
    F['Tuesday after a down Monday'] = mk((wd == 1) & (sc.pct_change().shift(1) < 0) & (wd.shift(1) == 0))
    F['Santa rally window (last 5 days of the year, first 2 of the next)'] = mk(((mon == 12) & (tdl <= 4)) | ((mon == 1) & (tdf <= 1)))
    F['"Sell in May" months (May to October)'] = mk((mon >= 5) & (mon <= 10))
    F['January'] = mk(mon == 1)
    F['Monday'] = mk(wd == 0)
    F['Friday'] = mk(wd == 4)
    # own season: this calendar month closed higher in 70%+ of the stock's earlier years (at least 8 earlier years), known beforehand
    mret = C.resample('ME').last().pct_change(fill_method=None); seas = pd.DataFrame(False, index=C.index, columns=C.columns)
    for m in range(1, 13):
        x = mret[mret.index.month == m]; w = (x > 0).astype(float).where(x.notna()); share = w.shift(1).expanding(8).mean()
        for dt_, row in share.iterrows():
            sel = (C.index.year == dt_.year) & (C.index.month == m)
            if sel.any(): seas.loc[sel] = np.repeat((row >= 0.7).values[None, :], sel.sum(), 0)
    F['Its own good month (rose in 7 of 10 earlier years)'] = seas & C.notna()
    return F

def outcomes(O, Hh, L):
    e = O.shift(-1); ret = (O.shift(-(H + 1)) / e - 1) * 100
    lo = L[::-1].rolling(H).min()[::-1].shift(-1); hi = Hh[::-1].rolling(H).max()[::-1].shift(-1)
    ok = ret.notna() & (ret.abs() < 300)
    return ret.where(ok), ((lo / e - 1) <= -0.10).where(ok), ((hi / e - 1) >= 0.10).where(ok), (ret > 0).where(ok)

def test(F, Y, q, rng):
    """Y: dict of outcome frames. q: quarter id per row. Returns per metric: fact value, ordinary value, difference, sd, by halves."""
    out = {}; n = int((F & Y['ret'].notna()).values.sum())
    if n < 300: return dict(n=n)
    for k, y in Y.items():
        v = y.values.astype('float64'); has = ~np.isnan(v); f = F.values & has
        g = lambda a: np.bincount(q, weights=a.sum(1), minlength=q.max() + 1)
        s1 = g(np.where(f, v, 0)); n1 = g(f.astype(float)); s0 = g(np.where(has, v, 0)); n0 = g(has.astype(float))
        stat = s1.sum() / n1.sum() - s0.sum() / n0.sum(); b = []
        for _ in range(NB):
            i = rng.integers(0, len(s1), len(s1))
            if n1[i].sum() > 0: b.append(s1[i].sum() / n1[i].sum() - s0[i].sum() / n0[i].sum())
        sd = float(np.std(b)); out[k] = dict(fact=float(s1.sum() / n1.sum()), ordinary=float(s0.sum() / n0.sum()), diff=float(stat), sd=sd, z=float(stat / sd) if sd > 0 else 0.0)
    out['n'] = n; out['days'] = int(F.any(axis=1).sum()); return out

def matched(F, Y, q, B, rng):
    out = {}; nq = q.max() + 1
    for k in ('ret', 'drop', 'jump', 'up'):
        v = Y[k].values.astype('float64'); has = ~np.isnan(v) & (B >= 0); f = F.values & has; S1 = np.zeros((nq, 10)); N1 = S1.copy(); S0 = S1.copy(); N0 = S1.copy()
        for b in range(10):
            m = B == b; g = lambda a: np.bincount(q, weights=a.sum(1), minlength=nq)
            S1[:, b] = g(np.where(f & m, v, 0)); N1[:, b] = g((f & m).astype(float)); S0[:, b] = g(np.where(has & m, v, 0)); N0[:, b] = g((has & m).astype(float))
        def st(i):
            n1 = N1[i].sum(0); n0 = N0[i].sum(0); ok = n0 > 0
            if n1[ok].sum() == 0: return None
            fact = S1[i][:, ok].sum() / n1[ok].sum(); exp = (n1[ok] * S0[i][:, ok].sum(0) / n0[ok]).sum() / n1[ok].sum(); return fact, exp
        a = st(np.arange(nq));
        if a is None: return {}
        b_ = [x[0] - x[1] for x in (st(rng.integers(0, nq, nq)) for _ in range(NB)) if x]; sd = float(np.std(b_))
        out[k] = dict(fact=float(a[0]), ordinary=float(a[1]), diff=float(a[0] - a[1]), sd=sd, z=float((a[0] - a[1]) / sd) if sd > 0 else 0.0)
    return out

def verdict(a, h1, h2):
    if a.get('n', 0) < 300: return 'too few cases'
    big = {}; small = True; passed = False
    for k in ('ret', 'drop', 'jump'):
        m = a[k]; lo, hi = m['diff'] - 1.96 * m['sd'], m['diff'] + 1.96 * m['sd']
        if k == 'ret': isbig = abs(m['diff']) >= 0.5; insmall = lo > -0.5 and hi < 0.5
        else:
            r = m['fact'] / m['ordinary']; isbig = r >= 1.3 or r <= 0.77
            insmall = (m['ordinary'] + lo) / m['ordinary'] > 0.77 and (m['ordinary'] + hi) / m['ordinary'] < 1.3
        same = h1.get(k) and h2.get(k) and np.sign(h1[k]['diff']) == np.sign(h2[k]['diff']) == np.sign(m['diff'])
        if abs(m['z']) >= ZBAR and isbig and same: passed = True
        small = small and insmall
    u = a['up']; small = small and abs(u['diff']) + 1.96 * u['sd'] < 3
    return 'matters' if passed else 'nothing' if small else 'unclear'

def run(path):
    O, Hh, L, C, V, spy, vix = load(path); keep = C.index >= START
    F = facts(O, Hh, L, C, V, spy, vix); ret, drop, jump, up = outcomes(O, Hh, L)
    cut = lambda x: x[keep]; Y = dict(ret=cut(ret), drop=cut(drop) * 100, jump=cut(jump) * 100, up=cut(up) * 100)
    for k in ('drop', 'jump', 'up'): Y[k] = Y[k].astype('float64')
    idx = C.index[keep]; q = pd.factorize(idx.to_period('Q'))[0]; a = idx < SPLIT; rng = np.random.default_rng(7); R = {}
    r1 = C.pct_change(fill_method=None); v20 = r1.rolling(20).std()[keep]; edges = np.nanquantile(v20.values, np.arange(0.1, 1, 0.1))
    B = np.where(np.isnan(v20.values), -1, np.searchsorted(edges, v20.values))
    for name, f in F.items():
        f = f[keep].fillna(False).astype(bool)
        all_ = test(f, Y, q, rng)
        h1 = test(f[a], {k: y[a] for k, y in Y.items()}, pd.factorize(idx[a].to_period('Q'))[0], rng)
        h2 = test(f[~a], {k: y[~a] for k, y in Y.items()}, pd.factorize(idx[~a].to_period('Q'))[0], rng)
        m = matched(f, Y, q, B, rng) if all_.get('n', 0) >= 300 else {}
        new = bool(m) and any((m[k]['fact'] / m[k]['ordinary'] >= 1.3 or m[k]['fact'] / m[k]['ordinary'] <= 0.77) and abs(m[k]['z']) >= ZBAR for k in ('drop', 'jump')) or (bool(m) and abs(m['ret']['diff']) >= 0.5 and abs(m['ret']['z']) >= ZBAR)
        R[name] = dict(all=all_, first=h1, second=h2, matched=m, verdict=verdict(all_, h1, h2), same_as_swings=not new)
    meta = dict(symbols=int(C.shape[1]), first=str(idx[0])[:10], last=str(idx[-1])[:10], horizon_days=H, rows=int(Y['ret'].notna().values.sum()), tried=len(F), zbar=ZBAR, source='Yahoo daily, adjusted', note=__doc__)
    return dict(meta=meta, facts=R), (F, Y, keep, C)

if __name__ == '__main__':
    res, _ = run(sys.argv[1]); json.dump(res, open(sys.argv[2], 'w'), indent=1)
    for n, r in sorted(res['facts'].items(), key=lambda kv: kv[1]['verdict']):
        a = r['all']
        if 'ret' not in a: print('%-9s %s n=%d' % (r['verdict'], n, a['n'])); continue
        m = r['matched']; print('   matched: ret %+5.2f/%+5.2f z%+5.1f  drop %4.1f/%4.1f z%+5.1f  jump %4.1f/%4.1f z%+5.1f  new=%s' % (m['ret']['fact'], m['ret']['ordinary'], m['ret']['z'], m['drop']['fact'], m['drop']['ordinary'], m['drop']['z'], m['jump']['fact'], m['jump']['ordinary'], m['jump']['z'], not r['same_as_swings'])) if r['verdict'] == 'matters' and m else None
        print('%-8s %-62s n=%7d ret %+5.2f vs %+5.2f (z%+5.1f) up %4.1f/%4.1f drop %4.1f/%4.1f (z%+5.1f) jump %4.1f/%4.1f (z%+5.1f)' % (r['verdict'], n[:62], a['n'], a['ret']['fact'], a['ret']['ordinary'], a['ret']['z'], a['up']['fact'], a['up']['ordinary'], a['drop']['fact'], a['drop']['ordinary'], a['drop']['z'], a['jump']['fact'], a['jump']['ordinary'], a['jump']['z']))
