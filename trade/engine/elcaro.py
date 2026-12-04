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
    return dict(z=round(zn, 2), up=up, zone=zone, bars=k, at=str(z.index[-1])[:16], px=round(float(c.iloc[-1]), 6), hist=[round(float(x), 2) for x in z.iloc[-40:]])

def rs(df, rule):
    return df['Close'].resample(rule, label='left', closed='left', origin='start_day' if rule.endswith('h') else 'start').last().dropna()

def one(sym):
    try:
        out = {}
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
        if len(d1):
            dc = d1['Close']
            out['1d'] = elc(dc)
            out['1w'] = elc(dc.resample('W-FRI').last().dropna())
            out['2w'] = elc(dc.resample('2W-FRI').last().dropna())
            out['1M'] = elc(dc.resample('ME').last().dropna())
        px = float(m15['Close'].dropna().iloc[-1]) if len(m15) else (float(d1['Close'].iloc[-1]) if len(d1) else None)
        return sym, dict(px=round(px, 6) if px else None, tf={k: v for k, v in out.items() if v})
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
