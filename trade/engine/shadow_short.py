# -*- coding: utf-8 -*-
"""WOLF short-trade SHADOW run (no alerts, no app screen, no money): records what three hourly / 2-day test rules would do live,
for the owner's review at the end of January 2027 (owner, 15 Dec 2026: "I want hourly and day trades; test first").
Rules come from the research thread (code in the project files: wolf-research-audit/code d2_hour2d, f1_rev_hourly, g1-g8).

Good day (A, B): SPY's previous daily close is above its EMA200 and below its EMA20.
A  "good-day morning" (hourly): at the 10:30 ET 1h bar the stock is above its SMA200 (daily) and 1h RSI(2) < 10.
   Buy at the next 1h open. Stop 2 x ATR14(1h) below entry. Sell at the next open after the first 1h close above the 1h EMA5,
   or after 2 trading days (14 bars) at the latest.
B  "2-day bounce": on a good day, at 15:30 ET the price is more than 5% below the close 5 trading days earlier and above its SMA200.
   Buy at 15:30, sell at the close 2 trading days later. Stocks and ETFs (SPY QQQ IWM DIA, sector SPDRs, SMH).
C  "bounce plus": at 15:30 ET (live prices) SPY is above its EMA200 and more than 2% below its close 5 days ago; the symbol is more than
   5% below its close 5 days ago, more than 2% below yesterday's close and above its SMA200. Buy at 15:30, take profit +2%, stop -8%,
   else sell at the close 2 trading days later. Only the 5 most liquid symbols per day, stocks and ETFs separately.
D  "4h oversold" (stocks, added 15 Dec 2026 from research n1_rsi_tf / n3_combo): 4h bars are 9:30-13:30 and 13:30-16:00 ET.
   When a 4h bar closes with RSI14 (4h) below 20, buy at the next 4h open and sell at the close 6 bars later. No stop yet.
   Backtest 255 stocks 2024-26, 0.1% cost: first half 70% up vs 54% normal (+1.9%), second half 58% vs 50% (+0.85%).
Stateless: every run rebuilds all trades since START from price history. Results include 0.1% round-trip costs.
Usage: python shadow_short.py <symbols.txt> <out.json>"""
import sys, json, time
import numpy as np, pandas as pd

START = '2026-12-15'
COST = 0.001
ETFS = ['SPY', 'QQQ', 'IWM', 'DIA', 'XLK', 'XLF', 'XLE', 'XLV', 'XLY', 'XLP', 'XLI', 'XLB', 'XLU', 'XLRE', 'XLC', 'SMH']

def ema(c, n): return c.ewm(span=n, adjust=False).mean()
def rsi(c, n):
    d = c.diff(); u = d.clip(lower=0).ewm(alpha=1 / n, adjust=False).mean(); v = (-d.clip(upper=0)).ewm(alpha=1 / n, adjust=False).mean()
    return 100 - 100 / (1 + u / v)
def atr(h, l, c, n):
    tr = pd.concat([h - l, (h - c.shift()).abs(), (l - c.shift()).abs()], axis=1).max(axis=1); return tr.rolling(n).mean()
def iso(t): return pd.Timestamp(t).tz_convert('UTC').strftime('%Y-%m-%dT%H:%MZ') if pd.Timestamp(t).tzinfo else str(t)[:10]
def rec(rule, grp, s, t, e, **k):
    return dict(rule=rule, grp=grp, sym=s, sig=iso(t), entry=round(float(e), 4), **{a: (round(float(b), 4) if isinstance(b, (float, np.floating)) else b) for a, b in k.items()})
def close_(r, px, t, why):
    r.update(exit=round(float(px), 4), exit_t=iso(t), why=why, r=round(100 * ((px / r['entry']) * (1 - COST / 2) / (1 + COST / 2) - 1), 2), status='closed'); return r

def load(syms):
    import yfinance as yf
    D, H = {}, {}
    for i in range(0, len(syms), 150):
        b = syms[i:i + 150]
        for k in range(3):
            try:
                d = yf.download(b, period='2y', interval='1d', auto_adjust=True, group_by='ticker', threads=True, progress=False)
                h = yf.download(b, period='60d', interval='60m', auto_adjust=True, group_by='ticker', threads=True, progress=False); break
            except Exception as e: print('dl retry', e, flush=True); time.sleep(10)
        for s in b:
            try:
                x = d[s][['Open', 'High', 'Low', 'Close', 'Volume']].dropna(subset=['Close']); y = h[s][['Open', 'High', 'Low', 'Close', 'Volume']].dropna(subset=['Close'])
                if x.index.tz is not None: x.index = x.index.tz_localize(None)
                if y.index.tz is None: y.index = y.index.tz_localize('UTC')
                y.index = y.index.tz_convert('America/New_York')
                if len(x) > 220 and len(y) > 50: D[s], H[s] = x, y
            except Exception: pass
    return D, H

def stock4h(h):
    day = pd.Series(h.index.date, index=h.index); k = day.groupby(day).cumcount()
    key = day.astype(str) + np.where(k.values >= 4, 'b', 'a')   # 9:30-13:30 = a, 13:30-16:00 = b
    g = h.groupby(key.values, sort=True)
    return pd.DataFrame(dict(Open=g.Open.first().values, High=g.High.max().values, Low=g.Low.min().values, Close=g.Close.last().values),
                        index=pd.DatetimeIndex([x.index[0] for _, x in g]))

def rule_d(H, start):
    out = []
    for s, h in H.items():
        if s in ETFS or len(h) < 80: continue
        f = stock4h(h); r14 = rsi(f.Close, 14)
        for i in range(20, len(f) - 1):
            if str(f.index[i].date()) < start or not (r14.iloc[i] < 20): continue
            e = float(f.Open.iloc[i + 1]); r = rec('D', 'STOCK', s, f.index[i + 1], e, rsi=round(float(r14.iloc[i]), 1), status='open')
            if i + 6 < len(f): close_(r, float(f.Close.iloc[i + 6]), f.index[i + 6], '6 bars')
            out.append(r)
    return out

def run(D, H, start=START):
    spy, spyh = D['SPY'], H['SPY']; sc = spy.Close
    e200, e20 = ema(sc, 200), ema(sc, 20)
    days = [d for d in spy.index if str(d.date()) >= start]
    out = []; cands = {'STOCK': {}, 'ETF': {}}
    for s, x in D.items():
        if s not in H: continue
        grp = 'ETF' if s in ETFS else 'STOCK'; h = H[s]; c = x.Close
        sma200 = c.rolling(200).mean(); dv = (c * x.Volume).rolling(20).mean()
        hc = h.Close; r2 = rsi(hc, 2); e5 = ema(hc, 5); a14 = atr(h.High, h.Low, hc, 14)
        hd = h.index.normalize().tz_localize(None); hm = h.index.hour * 60 + h.index.minute
        for d in days:
            i = spy.index.get_loc(d)
            if i < 6 or d not in x.index: continue
            j = x.index.get_loc(d)
            if j < 6: continue
            pc, ps = float(sc.iloc[i - 1]), float(sma200.iloc[j - 1])
            good = bool(pc > e200.iloc[i - 1] and pc < e20.iloc[i - 1])
            bars = np.flatnonzero(hd == d)
            if not len(bars): continue
            # ---- A: 10:30 ET hourly bar (stocks only)
            if grp == 'STOCK' and good:
                b = [k for k in bars if hm[k] == 630]
                if b:
                    b = b[0]
                    if float(hc.iloc[b]) > ps and r2.iloc[b] < 10 and b + 1 < len(h):
                        k0 = b + 1; e = float(h.Open.iloc[k0]); st = e - 2 * float(a14.iloc[b])
                        r = rec('A', grp, s, h.index[b], e, stop=st, status='open', bars=0)
                        for q in range(k0, len(h)):
                            r['bars'] = int(q - k0 + 1)
                            if h.Low.iloc[q] <= st: close_(r, min(float(h.Open.iloc[q]), st) if q > k0 else st, h.index[q], 'stop'); break
                            if q - k0 + 1 >= 14:
                                if q + 1 < len(h): close_(r, float(h.Open.iloc[q + 1]), h.index[q + 1], 'time')
                                break
                            if hc.iloc[q] > e5.iloc[q]:
                                if q + 1 < len(h): close_(r, float(h.Open.iloc[q + 1]), h.index[q + 1], 'ema5')
                                break
                        out.append(r)
            # ---- B and C: price at 15:30 ET = open of the 15:30 bar
            b = [k for k in bars if hm[k] == 930]
            if not b: continue
            b = b[0]; p = float(h.Open.iloc[b]); c5 = float(c.iloc[j - 5]); c1 = float(c.iloc[j - 1])
            fin = [x.index[j + k] for k in (1, 2) if j + k < len(x)]
            if good and p / c5 - 1 < -0.05 and p > ps:
                r = rec('B', grp, s, h.index[b], p, status='open')
                if len(fin) == 2: close_(r, float(c.loc[fin[1]]), fin[1], 'day2 close')
                out.append(r)
            sb = [k for k in np.flatnonzero(spyh.index.normalize().tz_localize(None) == d) if spyh.index[k].hour * 60 + spyh.index[k].minute == 930]
            if not sb: continue
            sp = float(spyh.Open.iloc[sb[0]])
            if sp > e200.iloc[i - 1] and sp / float(sc.iloc[i - 5]) - 1 < -0.02 and p / c5 - 1 < -0.05 and p / c1 - 1 < -0.02 and p > ps:
                cands[grp].setdefault(d, []).append((float(dv.iloc[j - 1]), s, h.index[b], p, fin, good))
    for grp, by in cands.items():
        for d, L in by.items():
            for dvv, s, t, p, fin, good in sorted(L, reverse=True)[:5]:   # the 5 most liquid per day
                x = D[s]; h = H[s]; r = rec('C', grp, s, t, p, tp=p * 1.02, stop=p * 0.92, good=good, status='open')
                tp, st = p * 1.02, p * 0.92
                after = h[(h.index.normalize().tz_localize(None) > d) & (h.index.normalize().tz_localize(None) <= (fin[-1] if fin else d + pd.Timedelta(days=10)))]
                for q in range(len(after)):
                    o_, lo, hi = float(after.Open.iloc[q]), float(after.Low.iloc[q]), float(after.High.iloc[q])
                    if lo <= st: close_(r, min(o_, st), after.index[q], 'stop'); break
                    if hi >= tp: close_(r, max(o_, tp), after.index[q], 'take profit'); break
                if r['status'] == 'open' and len(fin) == 2: close_(r, float(x.Close.loc[fin[1]]), fin[1], 'day2 close')
                out.append(r)
    out += rule_d(H, start)
    out.sort(key=lambda r: (r['sig'], r['rule'], r['sym']))
    summ = {}
    for k in ('A', 'B', 'C', 'D'):
        for g in ('STOCK', 'ETF'):
            cl = [r['r'] for r in out if r['rule'] == k and r['grp'] == g and r['status'] == 'closed']
            if any(r['rule'] == k and r['grp'] == g for r in out):
                summ[f'{k}-{g}'] = dict(n=len(cl), open=sum(1 for r in out if r['rule'] == k and r['grp'] == g and r['status'] == 'open'),
                                        win=round(100 * sum(1 for v in cl if v > 0) / len(cl)) if cl else None, avg=round(sum(cl) / len(cl), 2) if cl else None)
    return out, summ

if __name__ == '__main__':
    syms = [s.strip() for s in open(sys.argv[1]) if s.strip() and not s.startswith('#')]
    syms = sorted({s for s in syms if not s.endswith('-USD') and not s.startswith('^')} | set(ETFS))
    import os, pickle
    ck = os.environ.get('SS_CACHE')   # tests only: reuse downloaded prices
    if ck and os.path.exists(ck): D, H = pickle.load(open(ck, 'rb'))
    else:
        D, H = load(syms)
        if ck: pickle.dump((D, H), open(ck, 'wb'))
    out, summ = run(D, H, sys.argv[3] if len(sys.argv) > 3 else START)
    json.dump(dict(at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), start=START, note='shadow only: no alerts, no app, no money; review end of January 2027',
                   summary=summ, trades=out), open(sys.argv[2], 'w'), separators=(',', ':'), allow_nan=False)
    print(len(out), 'shadow trades', summ)
