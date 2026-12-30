# -*- coding: utf-8 -*-
"""What the market moons may say (22 Dec 2026, owner: "gold, VIX, dollar, US Treasuries: the ones that move stocks, not MU").
For each of them, from daily closes: the size of a normal day, and how often it went the OPPOSITE way of the S&P 500 on the same day.
Same-day movement is not a cause and not a forecast.   python engine/market_moons.py [folder of daily csv files + elc.json]  ->  market_moons.json
The optional folder adds BR (market breadth: share of WOLF's stocks that closed higher), its usual distance from 50 and its link with the S&P 500."""
import datetime as dt, json, os, sys, time, urllib.parse, urllib.request
import numpy as np, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__)); S = {'SPY': 'SPY', 'QQQ': 'QQQ', 'SMH': 'SMH', 'NVDA': 'NVDA', 'BTC': 'BTC-USD', 'GLD': 'GLD', 'VIX': '^VIX', 'DXY': 'DX-Y.NYB', 'US10Y': '^TNX', 'OIL': 'CL=F'}
FUNDS = set('SPY QQQ DIA IWM SMH SOXL TQQQ GLD SLV TLT XLE XLF XLK ARKK EEM GDX IBIT ETHA URA'.split())   # funds are not stocks; same list as MMF in trade/index.html


def close(s):
    u = f'https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(s)}?period1=1420070400&period2={int(time.time())}&interval=1d'
    r = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30))['chart']['result'][0]
    x = pd.Series(r['indicators']['quote'][0]['close'], index=[(dt.datetime.fromtimestamp(t + r['meta']['gmtoffset'], dt.timezone.utc)).date().isoformat() for t in r['timestamp']]).dropna(); return x[~x.index.duplicated(keep='last')]


C = {k: close(s) for k, s in S.items()}; today = dt.datetime.now(dt.timezone.utc).date().isoformat(); d = pd.DataFrame(C).loc[lambda x: x.index < today]; d = d[d['SPY'].notna()]
R = d.pct_change(fill_method=None); R['US10Y'] = d['US10Y'].diff()   # a yield moves in points, not in percent
out = dict(made=today, last=d.index[-1], days=250, sym={})
for k in S:
    if k == 'SPY': x = R[k].tail(250); out['sym'][k] = dict(sd=round(float(x.std() * 100), 3)); continue
    o = {}
    for n, w in (('1y', 250), ('10y', 2520)):
        z = R[[k, 'SPY']].dropna().tail(w); z = z[(z != 0).all(axis=1)]; o['same' + n] = round(100 * float((np.sign(z[k]) == np.sign(z['SPY'])).mean())); o['corr' + n] = round(float(z[k].corr(z['SPY'])), 2)
        sd = z[k].std(); big = z[z[k].abs() > sd]; o['up' + n] = round(100 * float(big[big[k] > 0]['SPY'].mean()), 2); o['dn' + n] = round(100 * float(big[big[k] < 0]['SPY'].mean()), 2); o['nbig' + n] = len(big)
    o['sd'] = round(float(R[k].dropna().tail(250).std() * (1 if k == 'US10Y' else 100)), 3); y = R[[k, 'SPY']].dropna(); o['by_year'] = {a: round(float(g[k].corr(g['SPY'])), 2) for a, g in y.groupby(y.index.str[:4])}; out['sym'][k] = o
if len(sys.argv) > 2:
    app = [t for t in json.load(open(sys.argv[2]))['items'] if os.path.exists(os.path.join(sys.argv[1], t + '.csv')) and t not in FUNDS]
    P = pd.DataFrame({t: pd.read_csv(os.path.join(sys.argv[1], t + '.csv'), index_col=0)['close'] for t in app}).sort_index(); r = P.pct_change(fill_method=None); n = r.notna().sum(axis=1)
    b = (100 * (r > 0).sum(axis=1) / n)[n > 200]; z = pd.concat([b.rename('b'), R['SPY']], axis=1).dropna()
    out['sym']['BR'] = dict(stocks=len(app), last=z.index[-1], sd=round(float(np.sqrt(((z['b'].tail(250) - 50) ** 2).mean())), 1), corr1y=round(float(z.tail(250).corr().iloc[0, 1]), 2), corr10y=round(float(z.tail(2520).corr().iloc[0, 1]), 2),
        by_year={a: round(float(g.corr().iloc[0, 1]), 2) for a, g in z.groupby(z.index.str[:4])})
json.dump(out, open(os.path.join(HERE, 'market_moons.json'), 'w'), indent=1)
for k, v in out['sym'].items(): print(k, v)
print(out['last'])
