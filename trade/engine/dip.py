# -*- coding: utf-8 -*-
"""WOLF Dip (shadow run, no alerts): buy a 3-day dip in a strong uptrend, exit on the bounce.

Rule (backtest 2005-2026, 1,080 stocks + coins, costs included: 6,121 trades, 67% won, profit factor 1.64; /mnt docs RESULTS.md):
  signal on the daily close: close > 1.10 x SMA200, RSI(2) < 5, three lower closes in a row,
  stocks also: 20-day dollar volume > $20M, ATR(14) >= 3% of price, S&P 500 (SPY) above its SMA200.
  buy at the next open; stop = entry - 3 x ATR(14) (fills at the open if it gaps through);
  sell at the next open after the first close above SMA5, or after 10 trading days.
The shadow run is stateless: every run rebuilds all trades since START from price history,
so the record is exactly what the backtest code would have done. Writes trade/data/dip.json.
"""
import sys, json, datetime as dt
import pandas as pd, numpy as np, yfinance as yf
import retired

START = '2026-12-15'   # shadow run began (owner chose: 2 weeks silent, then alerts)

def rsi(c, n):
    d = c.diff(); u = d.clip(lower=0).ewm(alpha=1/n, adjust=False).mean(); v = (-d.clip(upper=0)).ewm(alpha=1/n, adjust=False).mean()
    return 100 - 100 / (1 + u / v)

def prep(x, spy_ok):
    c, h, l = x.Close, x.High, x.Low
    x = x.copy()
    x['sma200'] = c.rolling(200).mean(); x['sma5'] = c.rolling(5).mean()
    tr = pd.concat([h - l, (h - c.shift()).abs(), (l - c.shift()).abs()], axis=1).max(axis=1); x['atr'] = tr.rolling(14).mean()
    x['rsi2'] = rsi(c, 2); x['vol20'] = (x.Volume * c).rolling(20).mean()
    x['spy'] = spy_ok.reindex(x.index).ffill().fillna(False).astype(bool)
    return x

def signals(x, crypto):
    c = x.Close
    s = (c > 1.1 * x.sma200) & (x.rsi2 < 5) & (c < c.shift()) & (c.shift() < c.shift(2)) & (c.shift(2) < c.shift(3))
    if not crypto: s &= (x.vol20 > 2e7) & (x.atr >= 0.03 * c) & x.spy
    return s.fillna(False).values

def trades(sym, x, crypto, start):
    O, H, L, C, A, S5 = (x[k].values for k in ('Open', 'High', 'Low', 'Close', 'atr', 'sma5'))
    sig, idx, n, out, i = signals(x, crypto), x.index, len(x), [], 0
    cost = 0.002 if crypto else 0.001
    while i < n:
        if not sig[i] or str(idx[i].date()) < start or np.isnan(A[i]): i += 1; continue
        t = {'sym': sym, 'kind': 'crypto' if crypto else 'stock', 'signal': str(idx[i].date()), 'signal_close': round(float(C[i]), 6), 'atr': round(float(A[i]), 6),
             # 15 Dec 2026 research: the same signal closing in the bottom 20% of its day range (IBS < 0.2) tested better (PF 1.86 vs 1.64); tagged so the shadow review can compare both
             'plus': bool((H[i] - L[i]) > 0 and (C[i] - L[i]) / (H[i] - L[i]) < 0.2)}
        if i == n - 1:   # signal on the last bar: buy at the next open
            t.update(state='buy_next_open', stop_est=round(float(C[i] - 3 * A[i]), 6)); out.append(t); break
        e = O[i + 1]; st = e - 3 * A[i]; t.update(entry=round(float(e), 6), entry_day=str(idx[i + 1].date()), stop=round(float(st), 6))
        j, px, why = i + 1, None, ''
        while j < n:
            if j > i + 1 and O[j] <= st: px, why = O[j], 'stop (gap)'; break
            if L[j] <= st: px, why = st, 'stop'; break
            if C[j] > S5[j]:
                if j + 1 < n: px, why, j = O[j + 1], 'bounce', j + 1
                else: t['state'] = 'sell_next_open'
                break
            if j - i >= 10:
                if j + 1 < n: px, why, j = O[j + 1], 'time', j + 1
                else: t['state'] = 'sell_next_open'
                break
            j += 1
        if px is None:
            t.setdefault('state', 'open'); t['last'] = round(float(C[-1]), 6); t['pnl'] = round(float(C[-1] / e - 1) * 100, 2); out.append(t); break
        t.update(state='closed', exit=round(float(px), 6), exit_day=str(idx[j].date()), why=why, r=round((float(px / e - 1) - cost) * 100, 2)); out.append(t); i = j
    return out

def main(syms_files, out_path):
    syms = []
    for f in syms_files:
        for s in open(f).read().split():
            if not s.startswith('^') and s not in syms and not retired.blocked(s): syms.append(s)   # SATS now belongs to another company
    D = yf.download(syms + (['SPY'] if 'SPY' not in syms else []), period='2y', interval='1d', auto_adjust=True, group_by='ticker', threads=True, progress=False)
    spy = D['SPY']['Close'].dropna(); spy_ok = spy > spy.rolling(200).mean()
    allt = []
    for s in syms:
        try: x = D[s].dropna(subset=['Close'])
        except KeyError: continue
        if len(x) < 220: continue
        cr = s.endswith('-USD')
        allt += trades(s.replace('-USD', ''), prep(x, spy_ok), cr, START)
    cl = [t for t in allt if t['state'] == 'closed']
    summ = {'closed': len(cl), 'won': sum(t['r'] > 0 for t in cl), 'avg_r': round(sum(t['r'] for t in cl) / len(cl), 2) if cl else None,
            'open': sum(t['state'] in ('open', 'sell_next_open') for t in allt), 'new': sum(t['state'] == 'buy_next_open' for t in allt)}
    json.dump({'at': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'rule': 'WOLF Dip v1 (shadow, no alerts)', 'start': START, 'symbols': len(syms),
               'backtest': {'trades': 6121, 'win': 67, 'avg': 1.14, 'pf': 1.64, 'period': '2005-2026'}, 'summary': summ,
               'trades': sorted(allt, key=lambda t: t['signal'], reverse=True)}, open(out_path, 'w'), indent=0)
    print('dip shadow:', summ)

if __name__ == '__main__':
    main(sys.argv[1:-1], sys.argv[-1])
