"""Why do the daily close and the last 5-minute candle of a stock differ (MU, 0.13%)? 23 Dec 2026.
The daily close is the closing AUCTION (16:00 New York); the last 5-minute candle ends with the last trade before it. Same Yahoo feed, ~58 sessions.
Prints per symbol group: how large the gap normally is, how often it is over the app's 0.25% limit, whether it leans one way, and MU against all others.
Run:  python3 close_gap_check.py <file with symbols>"""
import sys, json, numpy as np, pandas as pd, yfinance as yf
S = [s.strip() for s in open(sys.argv[1]).read().split() if s.strip() and '-USD' not in s]
R = []
for k in range(0, len(S), 30):
    c = S[k:k + 30]; m = yf.download(c, period='58d', interval='5m', prepost=True, auto_adjust=False, progress=False, group_by='ticker'); d = yf.download(c, period='70d', interval='1d', auto_adjust=False, progress=False, group_by='ticker')
    for s in c:
        try: a, b = m[s]['Close'].dropna(), d[s]['Close'].dropna()
        except KeyError: continue
        a.index = a.index.tz_convert('America/New_York')
        for day, g in a.groupby(a.index.date):
            if pd.Timestamp(day) not in b.index: continue
            r = g.between_time('15:50', '15:55'); p = g.between_time('16:00', '16:00')
            if len(r) and r.index[-1].strftime('%H:%M') == '15:55': R.append((s, str(day), 100 * (r.iloc[-1] / b[pd.Timestamp(day)] - 1), 100 * (p.iloc[-1] / b[pd.Timestamp(day)] - 1) if len(p) else np.nan))
T = pd.DataFrame(R, columns='s day gap post'.split()); g = T.gap.abs()
f = lambda x: dict(n=int(len(x)), median=round(float(x.abs().median()), 3), p95=round(float(x.abs().quantile(.95)), 3), over_025=round(float((x.abs() > .25).mean() * 100), 1), lean=round(float(x.mean()), 3))
rank = T.assign(a=g).groupby('s').a.median().rank(pct=True)
out = dict(symbols=int(T.s.nunique()), sessions=int(T.day.nunique()), all=f(T.gap), MU=f(T[T.s == 'MU'].gap), MU_rank_pct=round(float(rank.get('MU', np.nan) * 100)), MU_last5=T[T.s == 'MU'].tail(5)[['day', 'gap']].round(3).values.tolist(), first_candle_after_the_bell=f(T.post.dropna()), worst=T.loc[g.sort_values(ascending=False).index[:6], ['s', 'day', 'gap']].round(2).values.tolist())
json.dump(out, open(__file__.replace('.py', '.json'), 'w'), indent=1); print(json.dumps(out))
