"""Re-test of the safety stop of WOLF's 4h bounce rule '4hb' (judge 23 Dec 2026: "the buy card shows a stop 20% away, the tested average gain is +1.1%").
Same rule as elcaro.sig(buyz=-2.0, sellz=1.5, mx=30): buy when the yellow line turns up from <= -2 sigma, sell when it turns down from >= +1.5 sigma or after 30 candles.
Only the stop is varied. The whole two years of regular-hours 4h candles are walked (the engine keeps the last 400 candles only), cost 0.2% a trade,
a gap through the stop fills at the open. Entry at the close of the signal candle (as the engine counts) and, more strictly, at the next open.
Run: python3 stop4hb_backtest.py h1.pkl   (h1.pkl = dict symbol -> 1h OHLC frame, 730 days, from Yahoo)"""
import sys, os, pickle, numpy as np, pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
STOPS = [0.03, 0.05, 0.08, 0.10, 0.12, 0.15, 0.20, None]

def vol_line():
    import elcaro
    return elcaro.vol_of

def walk(h4, vol_of, stop, nxt, mk=None):
    c = h4['Close']; P = c.values; L = h4['Low'].values; O = h4['Open'].values; n = len(P)
    v = vol_of(c).values; sd = pd.Series(v).rolling(100).std(ddof=0).values; z = v / sd
    ins = False; out = []; e = eb = None
    for i in range(160, n - 1):
        tu = v[i] > v[i - 1] and v[i - 1] <= v[i - 2]; td = v[i] < v[i - 1] and v[i - 1] >= v[i - 2]
        if ins:
            if i < eb: continue
            why = 'stop' if stop and L[i] <= e * (1 - stop) else 'sell' if (td and z[i - 1] >= 1.5) else 'time' if i - eb >= 30 else None
            if why:
                px = min(O[i], e * (1 - stop)) if why == 'stop' else (O[i + 1] if nxt else P[i])
                out.append((c.index[eb], px / e - 1 - 0.002, why, float(L[eb:i + 1].min() / e - 1))); ins = False
                continue
        if not ins and tu and z[i - 1] <= -2.0 and (mk is None or mk[i] <= -1.5):   # mk = SPY's own line on the same candles: the three-star rule buys only while the market is washed out too
            ins = True; e = O[i + 1] if nxt else P[i]; eb = i + 1 if nxt else i
    return out

def table(T, mid):
    rows = []
    for s in STOPS:
        t = T[s]; r = np.array([x[1] for x in t]); a = np.array([x[0] < mid for x in t])
        f = lambda q: (round(100 * float((q > 0).mean())), round(100 * float(q.mean()), 2)) if len(q) else (None, None)
        rows.append(dict(stop='none' if s is None else f'{int(100 * s)}%', n=len(r), win=f(r)[0], avg=f(r)[1], h1=f(r[a]), h2=f(r[~a]), med=round(100 * float(np.median(r)), 2),
                         worst=round(100 * float(r.min()), 1), stopped=round(100 * float(np.mean([x[2] == 'stop' for x in t])), 1), tot=round(100 * float(r.sum()))))
    return rows

if __name__ == '__main__':
    H = pickle.load(open(sys.argv[1], 'rb')); vol_of = vol_line(); res = {}
    for nxt in (False, True):
        T = {s: [] for s in STOPS}; used = 0
        for sym, h1 in H.items():
            try:
                h1 = h1.copy(); h1.index = h1.index.tz_convert('America/New_York') if h1.index.tz is not None else h1.index.tz_localize('America/New_York')
                h4 = h1.resample('4h', origin='start_day', offset='9h30min').agg({'Open': 'first', 'High': 'max', 'Low': 'min', 'Close': 'last'}).dropna()
                if len(h4) < 400: continue
                used += 1
                for s in STOPS: T[s] += walk(h4, vol_of, s, nxt)
            except Exception as e: print('skip', sym, e)
        ds = sorted(x[0] for x in T[None]); mid = ds[len(ds) // 2]
        print(f"\n{'ENTRY AT NEXT OPEN' if nxt else 'ENTRY AT SIGNAL CLOSE (as the engine counts)'} · {used} stocks · {str(ds[0])[:10]} to {str(ds[-1])[:10]} · halves split at {str(mid)[:10]}")
        print('stop   n    win  avg%   first half   second half  median  worst   stopped%  sum%')
        R = table(T, mid); res['next_open' if nxt else 'close'] = R
        for r in R: print(f"{r['stop']:>5} {r['n']:5d} {r['win']:4d}% {r['avg']:+5.2f}  {r['h1'][0]}% {r['h1'][1]:+5.2f}   {r['h2'][0]}% {r['h2'][1]:+5.2f}   {r['med']:+5.2f}  {r['worst']:+6.1f}  {r['stopped']:5.1f}   {r['tot']:+d}")
        dd = np.array([x[3] for x in T[None]]); print('deepest fall inside a trade without any stop: 5% of trades fell below', round(100 * float(np.quantile(dd, .05)), 1), '%, 1% below', round(100 * float(np.quantile(dd, .01)), 1), '%')
    if len(sys.argv) > 2:
        import json; json.dump(res, open(sys.argv[2], 'w'), default=str)
