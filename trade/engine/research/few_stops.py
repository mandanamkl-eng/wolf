"""Will ordinary noise throw me out? Stop-loss study for "the few that matter" (23 Dec 2026).
Run: python3 few_stops.py d1.pkl coins.pkl out3.json [SYMBOL DAY]
Setup: buy at the next open, hold 10 trading days, stop X% under the entry (sold at the stop, or at the open if the day opens under it).
The forecast uses ONE thing known that evening: how big the stock's own daily moves were in the last 20 days (sigma).
  k = X / (sigma * sqrt(10))  = the stop distance measured in the stock's own usual 10-day move.
LEARNED on 2005-2015 only: for 25 bands of k, how often the stop was touched. CHECKED on 2016-today, which the table never saw:
per band, forecast against what happened. Same check on coins with the table learned on STOCKS (never fitted to coins).
Also, per stop size, with the stop and without it over the same entries: average result, how often the stop was touched,
how often the price was above the entry on day 10 after a touch ('thrown out by noise'), average loss when touched, worst tenth.
No costs: both sides hold the same entries; a stop adds one sale that the other side also makes on day 10.
Known weakness: today's stock list (dead companies missing) makes 'without a stop' look safer than it was."""
import sys, json, pickle, numpy as np, pandas as pd, few_facts as FF
H = 10; XS = (3, 5, 8, 10, 15, 20); CUT = '2016-01-01'

def paths(O, Hh, L, C, start):
    e = O.shift(-1).values; n = len(O); out = {}
    sig = C.pct_change(fill_method=None).rolling(20).std().values; end = O.shift(-(H + 1)).values / e - 1
    lows = np.stack([L.shift(-j).values / e - 1 for j in range(1, H + 1)]); opens = np.stack([O.shift(-j).values / e - 1 for j in range(1, H + 1)])
    ok = np.isfinite(end) & np.isfinite(sig) & (sig > 0) & np.isfinite(lows).all(0) & (np.abs(end) < 3) & (C.index >= start)[:, None]
    for X in XS:
        x = -X / 100; hitd = lows <= x; hit = hitd.any(0); first = hitd.argmax(0)
        fo = np.take_along_axis(opens, first[None], 0)[0]; fill = np.where(hit, np.minimum(x, fo), end)   # gap under the stop: sold at that open
        out[X] = dict(hit=hit, res=fill)
    return dict(ok=ok, sig=sig, end=end, st=out, idx=C.index)

def table(P, sel):
    """bands of k from the selected rows: edges + hit rate."""
    ks, hs = [], []
    for X in XS:
        m = P['ok'] & sel; ks.append((X / 100 / (P['sig'] * np.sqrt(H)))[m]); hs.append(P['st'][X]['hit'][m])
    k = np.concatenate(ks); h = np.concatenate(hs); edges = np.quantile(k, np.linspace(0, 1, 26)[1:-1]); b = np.searchsorted(edges, k)
    return edges, np.array([h[b == i].mean() for i in range(25)])

def check(P, sel, edges, rate):
    rows = []; allp, alla = [], []
    for X in XS:
        m = P['ok'] & sel; k = (X / 100 / (P['sig'] * np.sqrt(H)))[m]; p = rate[np.searchsorted(edges, k)]; a = P['st'][X]['hit'][m]
        q = np.quantile(p, [0.2, 0.4, 0.6, 0.8]); g = np.searchsorted(q, p)
        rows.append(dict(stop=X, n=int(m.sum()), forecast=round(100 * float(p.mean()), 1), happened=round(100 * float(a.mean()), 1),
                         fifths=[[round(100 * float(p[g == i].mean()), 1), round(100 * float(a[g == i].mean()), 1)] for i in range(5) if (g == i).any()]))
        allp.append(p); alla.append(a)
    p = np.concatenate(allp); a = np.concatenate(alla); dec = np.searchsorted(np.quantile(p, np.arange(0.1, 1, 0.1)), p)
    cal = [[round(100 * float(p[dec == i].mean()), 1), round(100 * float(a[dec == i].mean()), 1)] for i in range(10) if (dec == i).any()]
    return dict(by_stop=rows, tenths=cal, worst_gap=round(max(abs(x - y) for x, y in cal), 1))

def cost(P, sel):
    r = {}
    for X in XS:
        m = P['ok'] & sel; hit = P['st'][X]['hit'][m]; res = P['st'][X]['res'][m] * 100; end = P['end'][m] * 100
        r[X] = dict(n=int(m.sum()), touched=round(100 * float(hit.mean()), 1), thrown_out_then_higher=round(100 * float((end[hit] > 0).mean()), 1) if hit.any() else None,
                    with_stop=dict(avg=round(float(res.mean()), 2), loss_when_touched=round(float(res[hit].mean()), 1) if hit.any() else None, worst_tenth=round(float(np.quantile(res, 0.1)), 1), worst=round(float(res.min()), 1)),
                    without=dict(avg=round(float(end.mean()), 2), same_cases_end=round(float(end[hit].mean()), 1) if hit.any() else None, worst_tenth=round(float(np.quantile(end, 0.1)), 1), worst=round(float(end.min()), 1)))
    return r

if __name__ == '__main__':
    O, Hh, L, C, V, spy, vix = FF.load(sys.argv[1]); P = paths(O, Hh, L, C, FF.START); early = (C.index < CUT)[:, None]; late = ~early
    edges, rate = table(P, early); res = dict(meta=dict(learned='2005-2015', checked='2016-' + str(C.index[-1])[:10], stocks=int(C.shape[1]), horizon=H),
        table=dict(k_edges=[round(float(x), 3) for x in edges], touched=[round(100 * float(x), 1) for x in rate]),
        stocks_checked=check(P, late, edges, rate), stocks_cost_all_years=cost(P, np.ones_like(early)), stocks_cost_late=cost(P, late))
    D = pickle.load(open(sys.argv[2], 'rb')); idx = D['BTC-USD'].index; g = lambda k: pd.DataFrame({t: x[k] for t, x in D.items()}).reindex(idx)
    cP = paths(g('Open'), g('High'), g('Low'), g('Close'), '2015-01-01'); one = np.ones((len(idx), 1), bool)
    res['coins_checked_with_stock_table'] = check(cP, one, edges, rate); res['coins_cost'] = cost(cP, one); res['meta']['coins'] = len(D)
    if len(sys.argv) > 5:
        s, day = sys.argv[4], pd.Timestamp(sys.argv[5]); j = C.columns.get_loc(s); i = C.index.get_loc(day); sg = float(P['sig'][i, j]); col = np.zeros((1, C.shape[1]), bool); col[0, j] = True
        near = P['ok'] & col & (np.abs(np.log(P['sig'] / sg)) < 0.25)          # this stock's own days with about the same swing size (within a quarter)
        res['one'] = dict(sym=s, day=str(day)[:10], daily_swing_pct=round(100 * sg, 2), forecast={X: round(100 * float(rate[np.searchsorted(edges, X / 100 / (sg * np.sqrt(H)))]), 1) for X in XS},
                          own_similar_days=cost(P, near), own_similar_late=cost(P, near & late), own_all=cost(P, col))
    json.dump(res, open(sys.argv[3], 'w'), indent=1)
    c = res['stocks_checked']; print('stocks, checked on years never seen: tenths forecast/happened', c['tenths'], 'worst gap', c['worst_gap'])
    for r in c['by_stop']: print('  stop %2d%%  forecast %5.1f happened %5.1f  fifths %s' % (r['stop'], r['forecast'], r['happened'], r['fifths']))
    c = res['coins_checked_with_stock_table']; print('coins with the stock table: tenths', c['tenths'], 'worst gap', c['worst_gap'])
    for r in c['by_stop']: print('  stop %2d%%  forecast %5.1f happened %5.1f' % (r['stop'], r['forecast'], r['happened']))
    for nm in ('stocks_cost_all_years', 'coins_cost'):
        print(nm)
        for X, a in res[nm].items(): print('  stop %2d%% touched %5.1f then-higher %5.1f | with: avg %+5.2f loss %+6.1f worst10th %+6.1f worst %+6.1f | without: avg %+5.2f same-cases %+6.1f worst10th %+6.1f worst %+6.1f' % (X, a['touched'], a['thrown_out_then_higher'], a['with_stop']['avg'], a['with_stop']['loss_when_touched'], a['with_stop']['worst_tenth'], a['with_stop']['worst'], a['without']['avg'], a['without']['same_cases_end'], a['without']['worst_tenth'], a['without']['worst']))
    if 'one' in res:
        o = res['one']; print(o['sym'], o['day'], 'swing', o['daily_swing_pct'], 'forecast', o['forecast'])
        for nm in ('own_similar_days', 'own_similar_late'):
            for X, a in o[nm].items(): print('  %s stop %2d%% n %4d touched %5.1f then-higher %s | with avg %+5.2f loss %s | without avg %+5.2f same-cases %s worst10th %+6.1f' % (nm[4:], X, a['n'], a['touched'], a['thrown_out_then_higher'], a['with_stop']['avg'], a['with_stop']['loss_when_touched'], a['without']['avg'], a['without']['same_cases_end'], a['without']['worst_tenth']))
