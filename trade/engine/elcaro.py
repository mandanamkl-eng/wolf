# -*- coding: utf-8 -*-
"""WOLF Trade engine: Elcaro yellow line (reconstruction ELC-R) on 9 timeframes for a symbol list.
VOL = 1.6 * (HMA(25) - HMA(25)[1]);  sigma = stdev(VOL, 100) (population, like Pine);  z = VOL / sigma.
Output data/elc.json. Usage: python elcaro.py symbols.txt out.json"""
import sys, json, time, math, concurrent.futures as cf
import numpy as np, pandas as pd, yfinance as yf

def wma(x, n):
    w = np.arange(1, n + 1, dtype=float)
    return x.rolling(n).apply(lambda a: np.dot(a, w) / w.sum(), raw=True)
def hma(x, n=25):
    return wma(2 * wma(x, n // 2) - wma(x, n), int(round(math.sqrt(n))))
def elc(close):
    c = close.dropna()
    if len(c) < 140: return None
    h = hma(c, 25); vol = 1.6 * (h - h.shift(1)); sg = vol.rolling(100).std(ddof=0); z = vol / sg
    z = z.dropna(); v = vol.reindex(z.index)
    if len(z) < 5: return None
    zn = float(z.iloc[-1]); up = bool(v.iloc[-1] > v.iloc[-2])
    # bars since the line last turned
    d = np.sign(np.diff(v.values)); k = 0
    for s in d[::-1]:
        if (s > 0) == up: k += 1
        else: break
    zone = 3 if zn >= 3 else 2 if zn >= 2 else 1 if zn >= 1 else 0 if zn > -1 else -1 if zn > -2 else -2 if zn > -3 else -3
    return dict(z=round(zn, 2), up=up, zone=zone, bars=k, at=str(z.index[-1])[:16], px=round(float(c.iloc[-1]), 6), hist=[round(float(x), 2) for x in z.iloc[-40:]],
                vh=[round(float(x), 2) for x in (v / sg.iloc[-1]).iloc[-100:]], sh=[round(float(x), 2) for x in (sg.reindex(z.index) / sg.iloc[-1]).iloc[-100:]])

def sig(close, hi, lo, step, buyz=-1.5, sellz=1.0, stop=0.08, mx=60):
    # tested rule (stocks, 2024-2026): buy when the yellow line turns UP from <= -1.5 sigma, sell when it turns DOWN from >= +1 sigma (stop -8%, max 60 bars).
    # Only finished candles: drop the last bar if it has not closed yet.
    c = close.dropna()
    if len(c) < 160: return None
    now = pd.Timestamp.now(tz=c.index.tz) if c.index.tz is not None else pd.Timestamp.now()
    if c.index[-1] + pd.Timedelta(step) > now: c = c.iloc[:-1]
    hi = hi.reindex(c.index); lo = lo.reindex(c.index)
    h = hma(c, 25); v = (1.6 * (h - h.shift(1))).values; sd = pd.Series(v).rolling(100).std(ddof=0).values; z = v / sd
    P = c.values; L_ = lo.values; n = len(P); ins = False; e = None; eb = None; last = None; trades = []
    for i in range(max(120, n - 400), n):
        tu = v[i] > v[i - 1] and v[i - 1] <= v[i - 2]; td = v[i] < v[i - 1] and v[i - 1] >= v[i - 2]
        if ins:
            why = 'stop' if L_[i] <= e * (1 - stop) else 'sell' if (td and z[i - 1] >= sellz) else 'time' if i - eb >= mx else None
            if why:
                px = e * (1 - stop) if why == 'stop' else P[i]; r = px / e - 1 - 0.002
                trades.append(r); last = dict(ev='sell', why=why, at=str(c.index[i])[:16], px=round(float(px), 4), r=round(100 * r, 2), i=i); ins = False
                continue
        if not ins and tu and z[i - 1] <= buyz:
            ins = True; e = P[i]; eb = i; last = dict(ev='buy', at=str(c.index[i])[:16], px=round(float(e), 4), z=round(float(z[i - 1]), 2), i=i)
    st = 'wait'
    if last and last['i'] == n - 1: st = last['ev']           # event on the last finished candle = NEW signal
    elif ins: st = 'hold'
    out = dict(state=st, z=round(float(z[-1]), 2), up=bool(v[-1] > v[-2]), bar=str(c.index[-1])[:16], px=round(float(P[-1]), 4))
    if ins: out['entry'] = round(float(e), 4); out['since'] = str(c.index[eb])[:16]; out['pnl'] = round(100 * (P[-1] / e - 1), 2); out['stop'] = round(float(e * (1 - stop)), 4)
    if last: last.pop('i', None); out['last'] = last
    if trades: out['n'] = len(trades); out['win'] = round(100 * sum(1 for r in trades if r > 0) / len(trades)); out['avg'] = round(100 * sum(trades) / len(trades), 2)
    return out

def rs(df, rule):
    return df['Close'].resample(rule, label='left', closed='left', origin='start_day' if rule.endswith('h') else 'start').last().dropna()

def one(sym):
    try:
        out = {}; SG = {}
        t = yf.Ticker(sym)
        m15 = t.history(period='60d', interval='15m', auto_adjust=True)
        m30 = t.history(period='60d', interval='30m', auto_adjust=True)
        h1 = t.history(period='730d', interval='1h', auto_adjust=True)
        d1 = t.history(period='max', interval='1d', auto_adjust=True)
        if len(m15): out['15m'] = elc(m15['Close'])
        if len(m30): out['30m'] = elc(m30['Close'])
        if len(h1):
            out['1h'] = elc(h1['Close'])
            cr = sym.endswith('-USD')
            off = '0h' if cr else '9h30min'   # stocks: TradingView starts intraday bars at the 09:30 open
            out['4h'] = elc(h1['Close'].resample('4h', origin='start_day', offset=off).last().dropna())
            out['8h'] = elc(h1['Close'].resample('8h', origin='start_day', offset=off).last().dropna())
            if not cr:
                SG['1h'] = sig(h1['Close'], h1['High'], h1['Low'], '1h')
                h4 = h1.resample('4h', origin='start_day', offset=off).agg({'High': 'max', 'Low': 'min', 'Close': 'last'}).dropna()
                SG['4h'] = sig(h4['Close'], h4['High'], h4['Low'], '4h')
        if len(d1):
            dc = d1['Close']
            out['1d'] = elc(dc)
            out['1w'] = elc(dc.resample('W-FRI').last().dropna())
            out['2w'] = elc(dc.resample('2W-FRI').last().dropna())
            out['1M'] = elc(dc.resample('ME').last().dropna())
        px = float(m15['Close'].dropna().iloc[-1]) if len(m15) else (float(d1['Close'].iloc[-1]) if len(d1) else None)
        return sym, dict(px=round(px, 6) if px else None, tf={k: v for k, v in out.items() if v}, sig={k: v for k, v in SG.items() if v})
    except Exception as e:
        return sym, None

if __name__ == '__main__':
    syms = [x.strip() for x in open(sys.argv[1]) if x.strip() and not x.startswith('#')]
    res = {}
    with cf.ThreadPoolExecutor(4) as ex:
        for s, r in ex.map(one, syms):
            if r and r['tf']: res[s.replace('-USD', '').replace('^', '')] = dict(sym=s, **r)
    json.dump(dict(at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), n=len(res), items=res), open(sys.argv[2], 'w'), separators=(',', ':'), allow_nan=False)
    print(len(res), 'of', len(syms))
