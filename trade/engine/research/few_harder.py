"""Harder checks on "the size is known, the direction is not" (asked 23 Dec 2026).
Run: python3 few_harder.py d1.pkl coins.pkl out2.json [SYMBOL DAY]
1. Three yardsticks for every fact: any stock-day ('all'); the SAME stocks' own usual ('own': each stock's own rate, weighted by how often
   the fact fell on it); stocks swinging equally hard that day ('swing': ten groups by the last 20 daily moves). What is left over 'own' and
   'swing' is what the fact adds beyond "this is a jumpy stock".
2. Cycle (the engine's own elcaro.vol_of, z = line / its 100-day spread) and Momentum (MACD 12/26/9 as in the WOLF chart) as facts, daily.
3. Coins the same way (own file, same horizon; a coin day is a calendar day).
Margin of error: quarters resampled 400 times, on the difference to 'own'."""
import sys, os, json, pickle, numpy as np, pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import few_facts as FF, elcaro
NB = 400

def cyc(C):
    v = pd.DataFrame({t: elcaro.vol_of(C[t].dropna()).reindex(C.index) for t in C.columns}); z = v / v.rolling(100, min_periods=50).std(ddof=0)
    up = v > v.shift(1); m = C.ewm(span=12, adjust=False).mean() - C.ewm(span=26, adjust=False).mean(); h = m - m.ewm(span=9, adjust=False).mean()
    return v, z, up, m, h

def cycle_facts(C):
    v, z, up, m, h = cyc(C); tu = up & ~up.shift(1, fill_value=False) & v.shift(1).notna(); td = ~up & up.shift(1, fill_value=False) & v.notna()
    hu = h > h.shift(1); F = {}
    F['Cycle far from the middle (2 or more either side)'] = z.abs() >= 2
    F['Cycle near the middle (within half)'] = z.abs() <= 0.5
    F['Cycle high (+2 or more)'] = z >= 2
    F['Cycle low (-2 or less)'] = z <= -2
    F['Cycle turns up from low (-1 or less)'] = tu & (z.shift(1) <= -1)
    F['Cycle turns down from high (+1 or more)'] = td & (z.shift(1) >= 1)
    F['Cycle turns up from low AND Momentum rising'] = tu & (z.shift(1) <= -1) & hu
    F['Cycle turns down from high AND Momentum falling'] = td & (z.shift(1) >= 1) & ~hu & h.notna()
    F['Cycle rising AND Momentum rising'] = up & hu & v.notna()
    F['Cycle falling AND Momentum falling'] = ~up & ~hu & v.notna() & h.notna()
    F['Momentum (MACD) crosses up'] = (h > 0) & (h.shift(1) <= 0)
    F['Momentum (MACD) crosses down'] = (h < 0) & (h.shift(1) >= 0)
    return F

def three(f, Y, q, B, rng):
    """fact against all / own / swing, for drop, jump, up, ret."""
    out = {}; nq = q.max() + 1; n = 0
    for k, y in Y.items():
        v = y.values.astype('float64'); has = ~np.isnan(v); fm = f & has; n = int(fm.sum())
        if n < 200: return dict(n=n)
        base_s = np.nansum(np.where(has, v, 0), 0) / np.maximum(has.sum(0), 1)                       # each stock's own usual
        fact = v[fm].mean(); allb = v[has].mean(); own = (fm.sum(0) * base_s).sum() / n
        sw = None
        if B is not None:
            ok = fm & (B >= 0); e = 0.0
            for b in range(10):
                mb = has & (B == b); nb = (ok & (B == b)).sum()
                if nb: e += nb * v[mb].mean()
            sw = e / max(ok.sum(), 1)
        # margin on fact - own, by quarters
        d = np.where(fm, v - base_s[None, :], 0).sum(1); c = fm.sum(1); sq = np.bincount(q, weights=d, minlength=nq); cq = np.bincount(q, weights=c, minlength=nq); bs = []
        for _ in range(NB):
            i = rng.integers(0, nq, nq)
            if cq[i].sum(): bs.append(sq[i].sum() / cq[i].sum())
        sd = float(np.std(bs))
        out[k] = dict(fact=round(float(fact), 2), all=round(float(allb), 2), own=round(float(own), 2), swing=None if sw is None else round(float(sw), 2), sd=round(sd, 3), z=round(float((fact - own) / sd), 1) if sd else 0)
    out['n'] = n; return out

def panel(O, Hh, L, C, V, extra, start):
    keep = C.index >= start; ret, drop, jump, up = FF.outcomes(O, Hh, L); cut = lambda x: x[keep]
    Y = dict(drop=cut(drop).astype('float64') * 100, jump=cut(jump).astype('float64') * 100, up=cut(up).astype('float64') * 100, ret=cut(ret))
    idx = C.index[keep]; q = pd.factorize(idx.to_period('Q'))[0]; v20 = C.pct_change(fill_method=None).rolling(20).std()[keep]
    B = np.where(np.isnan(v20.values), -1, np.searchsorted(np.nanquantile(v20.values, np.arange(0.1, 1, 0.1)), v20.values)); rng = np.random.default_rng(7)
    return {n: three(f[keep].fillna(False).values.astype(bool), Y, q, B, rng) for n, f in extra.items()}, (Y, keep, B)

def stops(O, Hh, L, C, sym, mask):
    """For one stock: within 10 days from the next open, how often a stop X% under the entry is touched, and how often the price was
    nevertheless above the entry at the end ('shaken out'). mask = days counted (None = every day)."""
    e = O[sym].shift(-1); lo = L[sym][::-1].rolling(10).min()[::-1].shift(-1) / e - 1; end = O[sym].shift(-11) / e - 1
    ok = lo.notna() & end.notna() & (C.index >= FF.START); ok = ok & mask if mask is not None else ok; r = {}
    for x in (5, 8, 10, 15, 20):
        hit = ok & (lo <= -x / 100); r[x] = dict(hit=round(100 * hit.sum() / max(ok.sum(), 1), 1), shaken=round(100 * (hit & (end > 0)).sum() / max(hit.sum(), 1), 1))
    return dict(days=int(ok.sum()), stops=r, worst_dip_median=round(100 * float(lo[ok].median()), 1), worst_dip_1_in_10=round(100 * float(lo[ok].quantile(0.1)), 1))

if __name__ == '__main__':
    O, Hh, L, C, V, spy, vix = FF.load(sys.argv[1]); F = FF.facts(O, Hh, L, C, V, spy, vix)
    pick = ['Price under its 200-day average', 'Price 20% or more under its 200-day average', 'Rose 8% or more today', 'Fell 8% or more today', 'New one-year high today', 'RSI under 30', 'Five down days in a row', 'Its own swings are in their calmest tenth of the year', 'Its own swings are in their wildest tenth of the year', 'Market fell 2% or more today', 'Fear index (VIX) at 30 or more', 'Turn of the month (last day and first three)']
    X = {k: F[k] for k in pick}; r1 = C.pct_change(fill_method=None); d200 = C / C.ewm(span=200, adjust=False, min_periods=200).mean() - 1
    X['20% under the 200-day average AND rose 8% today'] = (d200 <= -0.2) & (r1 >= 0.08); X.update(cycle_facts(C))
    S, _ = panel(O, Hh, L, C, V, X, FF.START); res = dict(stocks=S, meta=dict(stocks=int(C.shape[1]), last=str(C.index[-1])[:10]))
    D = pickle.load(open(sys.argv[2], 'rb')); idx = D['BTC-USD'].index; g = lambda k: pd.DataFrame({t: x[k] for t, x in D.items()}).reindex(idx)
    cO, cH, cL, cC, cV = g('Open'), g('High'), g('Low'), g('Close'), g('Volume'); cr = cC.pct_change(fill_method=None); cd = cC / cC.ewm(span=200, adjust=False, min_periods=200).mean() - 1
    CX = {'Price 20% or more under its 200-day average': cd <= -0.2, 'Rose 8% or more today': cr >= 0.08, 'Fell 8% or more today': cr <= -0.08, 'Its own swings are in their calmest tenth of the year': cr.rolling(20).std().rolling(365).rank(pct=True) <= 0.1}; CX.update(cycle_facts(cC))
    res['coins'], _ = panel(cO, cH, cL, cC, cV, CX, '2015-01-01'); res['meta'].update(coins=int(cC.shape[1]), coins_first='2015-01-01')
    if len(sys.argv) > 5:
        sym, day = sys.argv[4], pd.Timestamp(sys.argv[5]); v, z, up, m, h = cyc(C[[sym]])
        res['one'] = dict(sym=sym, day=str(day)[:10], close=float(C.loc[day, sym]), vs200=round(100 * float(d200.loc[day, sym]), 1), day_move=round(100 * float(r1.loc[day, sym]), 1), cycle_z=round(float(z.loc[day, sym]), 2),
                          any_day=stops(O, Hh, L, C, sym, None), under20=stops(O, Hh, L, C, sym, d200[sym] <= -0.2), above200=stops(O, Hh, L, C, sym, d200[sym] > 0))
    json.dump(res, open(sys.argv[3], 'w'), indent=1)
    for grp in ('stocks', 'coins'):
        print('==', grp)
        for n, a in res[grp].items():
            if 'drop' not in a: print('  too few', n, a['n']); continue
            print('%-52s n=%7d | drop %5.1f all %4.1f own %4.1f swing %4.1f z%+5.1f | jump %5.1f all %4.1f own %4.1f swing %4.1f z%+5.1f | up %4.1f own %4.1f z%+4.1f | ret %+5.2f own %+5.2f z%+4.1f' % (n[:52], a['n'], a['drop']['fact'], a['drop']['all'], a['drop']['own'], a['drop']['swing'], a['drop']['z'], a['jump']['fact'], a['jump']['all'], a['jump']['own'], a['jump']['swing'], a['jump']['z'], a['up']['fact'], a['up']['own'], a['up']['z'], a['ret']['fact'], a['ret']['own'], a['ret']['z']))
    if 'one' in res: print(json.dumps(res['one']))
