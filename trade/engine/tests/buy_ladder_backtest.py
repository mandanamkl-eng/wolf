"""The Buy ladder on the symbol page (elcaro.ladder): what happens when somebody really places its three limit orders?
4h candles, only finished candles decide, orders work from the next candle, 0.2% cost, a gap through the stop fills at the open, target and fill never in the same candle.
One ladder per swing. Steps and sizes frozen at the first fill. Out at the target, the stop, or after 120 candles. Result = % of the money planned for the WHOLE trade and % of the money really used.
Run: python3 buy_ladder_backtest.py h1.pkl   (h1.pkl = (dict symbol -> 1h OHLC frame of 730 days from Yahoo, list of coins))"""
import sys, pickle, numpy as np, pandas as pd
from multiprocessing import Pool
N, MINSW, MAXB, COST = 120, .15, 120, .002
W = {'20/30/50': (.2, .3, .5), 'equal': (1/3, 1/3, 1/3), '50/30/20': (.5, .3, .2), 'step 1 only': (1, 0, 0)}
# stop: None, ('lo', x) = x under the swing low (= step 3), ('avg', x) = x under the average price paid
ST = {'none': None, '3% under step 3': ('lo', .03), '5% under step 3': ('lo', .05), '8% under step 3': ('lo', .08), '10% under step 3': ('lo', .10), '15% under step 3': ('lo', .15), '20% under step 3': ('lo', .20)}

def ladders(H, L, C):
    out = [None] * len(H)
    for i in range(N, len(H)):
        a = i - N + 1; ih = a + int(np.argmax(H[a:i + 1]))
        if ih - a < 3: continue
        hi, lo = H[ih], L[a:ih].min()
        if hi / lo - 1 < MINSW or L[ih:i + 1].min() < lo or C[i] < lo: continue
        out[i] = (hi, lo)
    return out

def walk(O, H, L, C, lad, w, stop, avgT):
    out = []; done = None; i = N; n = len(C)
    while i < n - 1:
        z = lad[i]
        if z is None or z[0] == done: i += 1; continue
        hi, lo = z; p = [hi - k * (hi - lo) for k in (.5, .786, 1.0)]; j = i + 1
        if not (L[j] <= p[0]): i += 1; continue          # nothing filled: tomorrow's ladder may be another one
        done = hi; e = j; f = [None] * 3; res = None; tgt = None
        while j < n:
            m = [x for x in range(3) if f[x] is not None and w[x] > 0]
            if m:
                s = lo * (1 - stop[1]) if stop else 0
                if stop and O[j] <= s: res = (O[j], 'stop'); break
            new = False
            for x in range(3):
                if f[x] is None and w[x] > 0 and L[j] <= p[x]: f[x] = min(O[j], p[x]); new = True
            m = [x for x in range(3) if f[x] is not None]; u = sum(w[x] for x in m); sh = sum(w[x] / f[x] for x in m); avg = u / sh
            if stop and L[j] <= lo * (1 - stop[1]): res = (lo * (1 - stop[1]), 'stop'); break
            tgt = avg + .382 * (hi - avg)
            if not new and H[j] >= tgt: res = (max(O[j], tgt), 'target'); break
            if j - e >= MAXB: res = (C[j], 'time'); break
            j += 1
        if res is None: break                                # still open at the end of the data: not counted
        r = res[0] / avg - 1 - COST; out.append((e, r * u, r, res[1], len(m), u)); i = j + 1
    return out

def one(a):
    t, d, coin = a; d = d.copy(); d.index = d.index.tz_convert('UTC' if coin else 'America/New_York')
    if not coin: d = d.between_time('09:30', '15:59')
    h = d.resample('4h', origin='start_day', offset='0h' if coin else '9h30min').agg({'Open': 'first', 'High': 'max', 'Low': 'min', 'Close': 'last'}).dropna()
    if len(h) < 400: return None
    O, H, L, C = (h[k].values for k in ('Open', 'High', 'Low', 'Close')); lad = ladders(H, L, C); R = {}
    for wn, w in W.items():
        for sn, s in ST.items(): R[wn, sn] = [(str(h.index[x[0]])[:10],) + x[1:] for x in walk(O, H, L, C, lad, w, s, True)]
    # any candle, held 25 candles (about the usual hold), same symbols and days
    q = C[25 + N:] / C[N:-25] - 1 - COST; return t, coin, R, q

if __name__ == '__main__':
    HH, cr = pickle.load(open(sys.argv[1], 'rb'))
    with Pool(4) as P: X = [x for x in P.map(one, [(t, d, t in cr) for t, d in HH.items() if t != 'TIA'], chunksize=4) if x]
    for coin in (False, True):
        G = [x for x in X if x[1] == coin]; q = np.concatenate([x[3] for x in G]); print(f"\n=== {'COINS' if coin else 'STOCKS'} {len(G)} symbols · any moment held 25 candles: {100*np.mean(q>0):.0f}% won, {100*q.mean():+.2f}%")
        print('sizes        stop               n    won  avg on planned  avg on used  halves(planned)   worst  worst5%  stopped  all 3 steps  profit factor')
        for k in G[0][2]:
            T = sorted(y for x in G for y in x[2][k]); r = np.array([y[1] for y in T]); u = np.array([y[2] for y in T]); m = len(T) // 2
            print(f"{k[0]:12s} {k[1]:17s} {len(T):5d} {100*np.mean(r>0):4.0f}%  {100*r.mean():+6.2f}%   {100*u.mean():+6.2f}%     {100*r[:m].mean():+.2f} / {100*r[m:].mean():+.2f}   {100*r.min():6.1f}  {100*np.quantile(r,.05):6.1f}  {100*np.mean([y[3]=='stop' for y in T]):5.0f}%  {100*np.mean([y[4]==3 for y in T]):5.0f}%   {r[r>0].sum()/-r[r<0].sum():.2f}")
        print('ladders from', T[0][0], 'to', T[-1][0])
