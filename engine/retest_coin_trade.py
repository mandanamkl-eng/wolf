"""Count of the coin trade rule of the Invest page ("CRYPTO TRADE +10%"): close above the 50-day average and 20% or more under the highest close of the last 20 days.
Buy at the next open, sell at +10%, else at the close of day 20, no stop. One trade at a time per coin. Yahoo daily prices.
python3 retest_coin_trade.py > retest_coin_trade.json"""
import json, urllib.request, concurrent.futures as cf, numpy as np, pandas as pd
C = 'BTC ETH LTC XRP BCH ADA DOGE LINK XLM ETC DASH ZEC XMR EOS TRX NEO BNB SOL AVAX DOT'.split(); END = 1798502400   # to 28 Dec 2026


def load(t):
    u = f'https://query1.finance.yahoo.com/v8/finance/chart/{t}-USD?interval=1d&period1=1400000000&period2={END}'
    q = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30))['chart']['result'][0]; z = q['indicators']['quote'][0]
    return t, pd.DataFrame({k: z[k] for k in ('open', 'high', 'low', 'close')}, index=pd.to_datetime(q['timestamp'], unit='s').normalize()).dropna()


def trades(d, sig, tgt=.10, mx=20):
    o, h, c = d.open.values, d.high.values, d.close.values; out = []; i = 50; n = len(c)
    while i < n - mx:
        if not sig[i]: i += 1; continue
        e = o[i + 1]; x = None
        for q in range(i + 1, i + 1 + mx):
            if h[q] >= e * (1 + tgt): x = max(o[q], e * (1 + tgt)) if q > i + 1 else e * (1 + tgt); break
        if x is None: x = c[q]
        out.append((d.index[i + 1].year, 100 * (x / e - 1))); i = q + 1
    return out


def stat(r):
    a = np.array([x for _, x in r]); f = lambda k: dict(win=round(float(100 * np.mean(a - k > 0)), 1), avg=round(float(np.mean(a - k)), 2))
    return dict(n=len(a), cost_02=f(.2), cost_20=f(2.0), median=round(float(np.median(a)), 1), worst=round(float(a.min()), 1)) if len(a) else dict(n=0)


if __name__ == '__main__':
    D = dict(cf.ThreadPoolExecutor(6).map(load, C)); R = {}; A = []
    for t, d in D.items():
        c = d.close; R[t] = trades(d, ((c > c.rolling(50).mean()) & (c <= .8 * c.rolling(20).max())).values); A += trades(d, np.ones(len(d), bool))
    al = [x for r in R.values() for x in r]
    print(json.dumps(dict(made='2026-12-30', data='Yahoo daily, to 28 Dec 2026', coins=len(D), rule=__doc__.split('\n')[0], all=stat(al), any_day=stat(A), sol=stat(R['SOL']), by_coin={t: stat(r) for t, r in R.items()},
          by_year={str(y): stat([x for x in al if x[0] == y]) for y in sorted({y for y, _ in al})}, limits=['only coins that still exist', 'few trades', 'coins fall together']), indent=1))
