# -*- coding: utf-8 -*-
"""WOLF Trade engine: Elcaro yellow line (reconstruction ELC-R) on 9 timeframes for a symbol list.
VOL = 1.6 * (HMA(25) - HMA(25)[1]);  sigma = stdev(VOL, 100) (population, like Pine);  z = VOL / sigma.
Output data/elc.json. Usage: python elcaro.py symbols.txt out.json"""
import sys, json, time, math, concurrent.futures as cf
import os
import numpy as np, pandas as pd, yfinance as yf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wolfdata as WD
from fillday import fill_days
import turnalarm

def wma(x, n):
    w = np.arange(1, n + 1, dtype=float)
    return x.rolling(n).apply(lambda a: np.dot(a, w) / w.sum(), raw=True)
def hma(x, n=25):
    return wma(2 * wma(x, n // 2) - wma(x, n), int(round(math.sqrt(n))))
K = np.array([0.128392022, 0.214377162, 0.261649749, 0.276058555, 0.264431790, 0.233725439, 0.190445617, 0.140293709, 0.087985060, 0.037196658, -0.009394748, -0.050016049, -0.083668122, -0.109982474, -0.129078185, -0.141428618, -0.147743678, -0.148870557, -0.145713743, -0.139173596, -0.130101823, -0.119271612, -0.107359971, -0.094939806, -0.082479416, -0.070347357, -0.058820899, -0.048096626, -0.038302052, -0.029507371, -0.021736732, -0.014978626, -0.009195140, -0.004329963, -0.000315121, 0.002923499, 0.005461755, 0.007373861, 0.008729868, 0.009593899, 0.010022996, 0.010066491, 0.009765783, 0.009154460, 0.008258684, 0.007097802, 0.005685131, 0.004028912, 0.002133383])   # exact Elcaro VOL kernel (49 taps on price changes), corr 1.000 with TradingView

def cut(d, rule, off, agg):
    """Hourly candles into longer ones, always at the same New York clock time (stocks: 09:30 and 13:30 for 4h), summer and winter.
    28 Dec 2026: resample() on an index with a time zone counts real hours from the first day of the 700 days, so after a clock change every
    candle was cut an hour off: in summer 06:30, 10:30, 14:30 (three a day), and from 7 Feb 2027 the winter candles would have been 08:30 and 12:30."""
    z = d.index.tz
    if z is None or str(z) == 'UTC': return d.resample(rule, origin='start_day', offset=off).agg(agg).dropna()
    x = d.copy(); x.index = d.index.tz_localize(None); r = x.resample(rule, origin='start_day', offset=off).agg(agg).dropna()
    r.index = r.index.tz_localize(z, ambiguous=np.ones(len(r), bool), nonexistent='shift_forward'); return r

def vol_of(c):
    d = c.diff().fillna(0).values; v = np.convolve(d, K)[:len(d)]; v[:50] = np.nan
    return pd.Series(v, index=c.index)

def divs(v, hi, lo, n0):
    """TradingView divergence logic on VOL (pivot 1/1, range 1..60). Returns [[i_prev, i_now, type]] with indexes relative to n0."""
    out = []; pl = ph = None; N = len(v)
    for j in range(max(1, n0 - 70), N - 1):
        if np.isnan(v[j - 1]) or np.isnan(v[j + 1]): continue
        if v[j] < v[j - 1] and v[j] < v[j + 1]:
            if pl is not None and 1 <= j - pl <= 61 and j >= n0 and pl >= n0:
                if v[j] > v[pl] and lo[j] < lo[pl]: out.append([pl - n0, j - n0, 'b'])
                elif v[j] < v[pl] and lo[j] > lo[pl]: out.append([pl - n0, j - n0, 'hb'])
            pl = j
        if v[j] > v[j - 1] and v[j] > v[j + 1]:
            if ph is not None and 1 <= j - ph <= 61 and j >= n0 and ph >= n0:
                if v[j] < v[ph] and hi[j] > hi[ph]: out.append([ph - n0, j - n0, 's'])
                elif v[j] > v[ph] and hi[j] < hi[ph]: out.append([ph - n0, j - n0, 'hs'])
            ph = j
    return out

def trail(C, H, L, n=10, m=3.0):
    """Trend trail = Supertrend(10, 3): a line under price in an uptrend, above price in a downtrend."""
    N = len(C); tr = np.maximum(H[1:] - L[1:], np.maximum(abs(H[1:] - C[:-1]), abs(L[1:] - C[:-1]))); tr = np.r_[H[0] - L[0], tr]
    atr = pd.Series(tr).ewm(alpha=1 / n, adjust=False).mean().values; hl = (H + L) / 2
    ub = hl + m * atr; lb = hl - m * atr; fu = ub.copy(); fl = lb.copy(); d = np.ones(N); st = np.zeros(N)
    for i in range(1, N):
        fu[i] = ub[i] if (ub[i] < fu[i - 1] or C[i - 1] > fu[i - 1]) else fu[i - 1]
        fl[i] = lb[i] if (lb[i] > fl[i - 1] or C[i - 1] < fl[i - 1]) else fl[i - 1]
        d[i] = 1 if C[i] > fu[i - 1] else -1 if C[i] < fl[i - 1] else d[i - 1]
        st[i] = fl[i] if d[i] > 0 else fu[i]
    return st, d

def elc(close, hi=None, lo=None, op=None):
    c = close.dropna()
    if len(c) < 110: return None
    vol = vol_of(c); sg = vol.rolling(100, min_periods=50).std(ddof=0); z = vol / sg
    ok = z.dropna().index
    if len(ok) < 5: return None
    v = vol.reindex(ok); z = z.reindex(ok)
    zn = float(z.iloc[-1]); up = bool(v.iloc[-1] > v.iloc[-2])
    d = np.sign(np.diff(v.values)); k = 0
    for s_ in d[::-1]:
        if (s_ > 0) == up: k += 1
        else: break
    zone = 3 if zn >= 3 else 2 if zn >= 2 else 1 if zn >= 1 else 0 if zn > -1 else -1 if zn > -2 else -2 if zn > -3 else -3
    sN = float(sg.iloc[-1]); W = min(100, len(v)); vv = vol.values; n0 = len(vv) - W
    w34 = np.lib.stride_tricks.sliding_window_view(vv[n0 - 33:], 34)   # the 34 candles up to each shown candle; one call instead of 200 (26 Dec 2026, same values)
    hb, lb = ([round(float(x) / sN, 2) for x in q] for q in np.percentile(w34, (89.5, 10.5), axis=1))
    H = (hi.reindex(c.index).values if hi is not None else c.values); L = (lo.reindex(c.index).values if lo is not None else c.values)
    at_ = str(z.index[-1].tz_convert('UTC') if getattr(z.index[-1], 'tzinfo', None) else z.index[-1])[:16]
    return dict(z=round(zn, 2), up=up, zone=zone, bars=k, at=at_, ts=WD.iso_wall(at_, 'UTC'), px=round(float(c.iloc[-1]), 6),
                hist=[round(float(x), 2) for x in z.iloc[-40:]],
                vh=[round(float(x) / sN, 2) for x in vv[n0:]], sh=[round(float(x) / sN, 2) for x in sg.values[n0:]], hb=hb, lb=lb,
                tm=[int(pd.Timestamp(ts).timestamp() // 60) for ts in c.index[n0:]],
                dv=divs(vv, H, L, n0), **_tr(c.values, H, L, n0, op.reindex(c.index).values if op is not None else None))

def _tr(C, H, L, n0, O=None):
    ok = ~(np.isnan(H) | np.isnan(L)); H = np.where(ok, H, C); L = np.where(ok, L, C)
    st, d = trail(C, H, L); g = lambda a: [float(f'{x:.6g}') for x in a[n0:]]
    oh = dict(po=g(np.where(np.isnan(O), C, O)), ph=g(H), pl=g(L)) if O is not None else {}
    return dict(pc=g(C), tr=g(st), **oh, tu=int(d[-1]), tb=int(next((k for k in range(1, len(d)) if d[-1 - k] != d[-1]), len(d))))

def levels(d1, n=3):
    """Support / resistance from daily candles: swing highs and lows where price turned, merged when close together.
    Looks at the last ~18 months first, then further back if fewer than n levels are found. If history has none
    (price at a new low/high), the gap is filled with a volatility estimate (one typical monthly move per step), flagged 'e'.
    Returns the n nearest below and above the last price: [price, touches, last date, 'e' if estimate]."""
    d0 = d1.dropna()
    if len(d0) < 60: return None
    px = float(d0['Close'].iloc[-1]); atr = float(np.mean((d0['High'] - d0['Low']).values[-30:])); tol = max(atr * 0.8, px * 0.012)
    def scan(d, w):
        H, L = d['High'].values, d['Low'].values; pts = []
        for i in range(w, len(d) - w):
            if H[i] == H[i - w:i + w + 1].max(): pts.append((float(H[i]), i))
            if L[i] == L[i - w:i + w + 1].min(): pts.append((float(L[i]), i))
        pts.sort(); cl = []
        for p, i in pts:
            if cl and p - cl[-1]['p'] <= tol: c = cl[-1]; c['s'].append(p); c['i'].append(i); c['p'] = float(np.mean(c['s']))
            else: cl.append(dict(p=p, s=[p], i=[i]))
        return [[round(c['p'], 6), len(c['s']), str(d.index[max(c['i'])])[:10]] for c in cl]
    up, dn = [], []
    for days, w in ((380, 4), (1300, 8), (len(d0), 15)):
        out = scan(d0.iloc[-days:], w)
        for x in out:
            if x[0] < px * 0.995 and len(dn) < 3 * n and all(abs(x[0] - y[0]) > tol for y in dn): dn.append(x)
            if x[0] > px * 1.005 and len(up) < 3 * n and all(abs(x[0] - y[0]) > tol for y in up): up.append(x)
        dn = sorted(dn, key=lambda x: -x[0])[:n]; up = sorted(up, key=lambda x: x[0])[:n]
        if len(dn) >= n and len(up) >= n: break
    r = d0['Close'].pct_change().dropna().values[-250:]; sm = float(np.std(r) * np.sqrt(21)) if len(r) > 30 else 0.1
    k = 1
    while len(dn) < n: base = dn[-1][0] if dn else px; dn.append([round(base * (1 - sm * 0.6), 6), 0, '', 'e']); k += 1
    while len(up) < n: base = up[-1][0] if up else px; up.append([round(base * (1 + sm * 0.6), 6), 0, '', 'e'])
    H, L = d0['High'].values, d0['Low'].values
    return dict(up=up, dn=dn, hi52=round(float(H[-252:].max()), 6), lo52=round(float(L[-252:].min()), 6))

def ladder(h4, n=120, minsw=0.15):
    """Buy ladder from our Mandana T/I indicator (4h): previous up-swing = highest high of the last n candles and the lowest low before it;
    three limit-buy levels at 0.5 / 0.786 / 1.0 of that swing, money 20 / 30 / 50 %, target = cost + 0.382 x (swing high - cost)."""
    d = h4.dropna().iloc[-n:]
    if len(d) < 40: return None
    H, L = d['High'].values, d['Low'].values; ih = int(np.argmax(H))
    if ih < 3: return None
    hi = float(H[ih]); lo = float(L[:ih].min()); sw = hi / lo - 1
    if sw < minsw: return None
    lv = [[round(hi - k * (hi - lo), 6), w] for k, w in ((0.5, 20), (0.786, 30), (1.0, 50))]
    br = bool(L[ih:].min() < lo)   # broken: after the high the price fell below the swing low, so every step was filled and the swing failed
    return dict(hi=round(hi, 6), lo=round(lo, 6), sw=round(100 * sw, 1), lv=lv, tg=[round(p + 0.382 * (hi - p), 6) for p, _ in lv], br=br)

def sig(close, hi, lo, step, buyz=-1.5, sellz=1.0, stop=0.08, mx=60, mkt=None, mz=99.0, ok=None, op=None):
    # tested rule (exact Elcaro VOL, stocks): buy when the yellow line turns UP from <= buyz sigma, sell when it turns DOWN from >= +1 sigma.
    # Smart rules (tested Dec 2026, 267 stocks, first half picks / second half checks), market filter = SPY's own yellow line on the same timeframe:
    #   4h swing : stock turns up from <=-2σ while SPY <=-1.5σ, sell on turn-down from >=+1.5σ, safety stop 20%, max 30 bars -> n=1025, 65% win both halves, +2.1%/+1.9% per trade, ~9 trading days
    #   30m short: stock turns up from <=-1.5σ while SPY <=-1.5σ, sell on turn-down from >=+0.5σ, safety stop 10%, max 16 bars -> n=828, 59-60% win, +0.4%/+1.5%, ~6-7 trading hours (only 60 days of data)
    #   Fast exits ("sell if not working after 1-4 bars") and tight stops lowered results in every test.
    # Only finished candles: drop the last bar if it has not closed yet.
    c = close.dropna()
    if len(c) < 160: return None
    now = pd.Timestamp.now(tz=c.index.tz) if c.index.tz is not None else pd.Timestamp.now()
    end = c.index[-1] + pd.Timedelta(step)
    # audit W19 (15 Dec 2026): the last US stock bar of the day (13:30-16:00 New York) is finished at the 16:00 close, not 4 hours after it started
    if c.index.tz is not None and str(c.index.tz) == 'America/New_York':
        cl = c.index[-1].normalize() + pd.Timedelta(hours=16)
        if c.index[-1] < cl < end: end = cl
    if end > now: c = c.iloc[:-1]
    hi = hi.reindex(c.index); lo = lo.reindex(c.index)
    O_ = op.reindex(c.index).values if op is not None else None   # correction 2026-12-14 (CORRECTIONS.md #1): a gap through the stop fills at the open
    v = vol_of(c).values; sd = pd.Series(v).rolling(100).std(ddof=0).values; z = v / sd
    M = mkt.reindex(c.index, method='ffill').values if mkt is not None else np.full(len(c), -99.0)
    OK = ok.reindex(c.index, method='ffill').fillna(False).values.astype(bool) if ok is not None else np.ones(len(c), bool)
    NF = len(close.dropna()); TL = []
    P = c.values; L_ = lo.values; n = len(P); ins = False; e = None; eb = None; last = None; trades = []
    for i in range(max(160, n - 400), n):
        tu = v[i] > v[i - 1] and v[i - 1] <= v[i - 2]; td = v[i] < v[i - 1] and v[i - 1] >= v[i - 2]
        if ins:
            why = 'stop' if L_[i] <= e * (1 - stop) else 'sell' if (td and z[i - 1] >= sellz) else 'time' if i - eb >= mx else None
            if why:
                px = (min(float(O_[i]), e * (1 - stop)) if O_ is not None and O_[i] == O_[i] else e * (1 - stop)) if why == 'stop' else P[i]; r = px / e - 1 - 0.002
                trades.append(r); TL.append([eb, round(float(e), 4), i, round(float(px), 4), round(100 * r, 2)]); last = dict(ev='sell', why=why, buy_at=str(c.index[eb])[:16], entry=round(float(e), 4), at=str(c.index[i])[:16], px=round(float(px), 4), r=round(100 * r, 2), i=i); ins = False
                continue
        if not ins and tu and z[i - 1] <= buyz and M[i] <= mz and OK[i]:
            ins = True; e = P[i]; eb = i; last = dict(ev='buy', at=str(c.index[i])[:16], px=round(float(e), 4), z=round(float(z[i - 1]), 2), i=i)
    st = 'wait'
    if last and last['i'] == n - 1: st = last['ev']           # event on the last finished candle = NEW signal
    elif ins: st = 'hold'
    out = dict(state=st, z=round(float(z[-1]), 2), up=bool(v[-1] > v[-2]), bar=str(c.index[-1])[:16], px=round(float(P[-1]), 4))
    out['near'] = bool((not ins) and z[-1] <= buyz + 0.5 and M[-1] <= mz + 0.5 and OK[-1])   # all filters close: a BUY may come soon
    if ins: out['entry'] = round(float(e), 4); out['since'] = str(c.index[eb])[:16]; out['pnl'] = round(100 * (P[-1] / e - 1), 2); out['stop'] = round(float(e * (1 - stop)), 4)
    if last: last.pop('i', None); out['last'] = last
    o = lambda k: NF - 1 - k   # bars before the newest candle (for the chart arrows)
    out['tl'] = [[o(a), b, o(c2), d, r] for a, b, c2, d, r in TL if o(a) < 100][-8:]
    if ins: out['eo'] = o(eb)
    if trades: out['n'] = len(trades); out['win'] = round(100 * sum(1 for r in trades if r > 0) / len(trades)); out['avg'] = round(100 * sum(trades) / len(trades), 2); out['small'] = len(trades) < 30   # data-QA review 19: under 30 trades the win rate means nothing
    return sig_times(out, str(c.index.tz) if c.index.tz is not None else 'UTC')

def sig_times(out, tz):
    """Data-QA review 4 (19 Dec 2026): bar / since / last.at / last.buy_at are wall-clock texts in the candle's own zone (New York for stocks,
    UTC for coins). The zone is now written (tz) and every time has an ISO twin with its offset: bar_ts, since_ts, last.ts, last.buy_ts.
    All of them are the START of the candle; the signal is known when that candle closes."""
    out['tz'] = tz; out['bar_ts'] = WD.iso_wall(out.get('bar'), tz)
    if out.get('since'): out['since_ts'] = WD.iso_wall(out['since'], tz)
    l = out.get('last')
    if l:
        l['ts'] = WD.iso_wall(l.get('at'), tz)
        if l.get('buy_at'): l['buy_ts'] = WD.iso_wall(l['buy_at'], tz)
        if l.get('ev') == 'sell': l['exit'] = {'sell': 'rule', 'stop': 'stop', 'time': 'time'}.get(l.get('why'), 'rule')
    return out

AG = {'Open': 'first', 'High': 'max', 'Low': 'min', 'Close': 'last'}
AGV = dict(AG, Volume='sum')   # chart frames only (WOLF chart volume); signal frames keep AG exactly as tested
MKT = {}

def rsi2j(c):
    d = np.diff(c, prepend=c[0]); u = pd.Series(np.clip(d, 0, None)).ewm(alpha=0.5, adjust=False).mean().values
    dn = pd.Series(np.clip(-d, 0, None)).ewm(alpha=0.5, adjust=False).mean().values
    return 100 - 100 / (1 + u / np.maximum(dn, 1e-12))

# WOLF 90 per ETF: independent re-test 16 Dec 2026 (Yahoo daily 2005-2026, entry next open, 0.2% costs, no stop), both halves positive, 0 losing years on SMH / XLK.
# (trades, win %, avg % per trade, worst trade %, backtest line, why line). Report: project files wolf-rules/alpha-lab/app-tools/REPORT-TPS-FA.md
import claims as _CL
TPS_ST = _CL.TPS   # one table for the app text, the alert and claims.json (see claims.py)

def tps(d1, fin=True):
    """WOLF 90: TPS ladder on QQQ / SPY (re-tested 15 Dec 2026, QQQ 1999-2026, entry next open, 0.2% costs: 391 trades, 86% win, +1.1% per trade, PF 6.5, worst -7%; SPY 82% win, +0.75%. Same-day close entry would be ~92%).
    Arm when RSI(2) < 25 above the 200-day MA; add 1/2/3/4 units on every lower close; sell all when RSI(2) > 70. Finished daily bars only."""
    d = d1.dropna(subset=['Close'])
    if fin and len(d) and str(d.index[-1])[:10] >= time.strftime('%Y-%m-%d', time.gmtime(time.time() - 21 * 3600)):
        now = pd.Timestamp.now('UTC')
        if not (now.hour >= 21 or now.hour < 5): d = d.iloc[:-1]   # today's daily candle not closed yet (US close 21:00 UTC winter)
    C = d['Close'].values
    if len(C) < 260: return None
    r2 = rsi2j(C); ma200 = pd.Series(C).rolling(200).mean().values
    units = []; last = None; W = [1, 2, 3, 4]
    for i in range(220, len(C)):
        dt = str(d.index[i])[:10]
        if units:
            if r2[i] > 70:
                b = sum(p * w for p, w in units) / sum(w for _, w in units)
                last = dict(ev='sell', at=dt, px=round(float(C[i]), 2), entry=round(float(b), 2), r=round(float(100 * (C[i] / b - 1)), 2), units=len(units)); units = []
            elif len(units) < 4 and C[i] < units[-1][0]:
                units.append((float(C[i]), W[len(units)])); last = dict(ev='buy', at=dt, px=round(float(C[i]), 2), unit=len(units))
        elif r2[i] < 25 and C[i] > ma200[i]:
            units.append((float(C[i]), 1)); last = dict(ev='buy', at=dt, px=round(float(C[i]), 2), unit=1)
    out = dict(state='hold' if units else 'wait', last=last, n=None, win=None, avg=None, px=round(float(C[-1]), 2), r2=round(float(r2[-1]), 1), ma=round(float(ma200[-1]), 2), a200=bool(C[-1] > ma200[-1]))
    if units:
        b = sum(p * w for p, w in units) / sum(w for _, w in units)
        out.update(units=[[round(p, 2), w] for p, w in units], basis=round(float(b), 2), nxt=round(float(units[-1][0]), 2) if len(units) < 4 else None)
        if last and last['ev'] == 'buy' and last['at'] == str(d.index[-1])[:10]: out['state'] = 'buy'
    elif last and last['ev'] == 'sell' and last['at'] == str(d.index[-1])[:10]: out['state'] = 'sell'
    return out

def market():
    t = yf.Ticker('SPY'); h1 = t.history(start=(pd.Timestamp.now('UTC') - pd.Timedelta(days=700)).strftime('%Y-%m-%d'), interval='1h', auto_adjust=True); m30 = t.history(period='60d', interval='30m', auto_adjust=True)
    zz = lambda c: vol_of(c) / vol_of(c).rolling(100).std(ddof=0)
    MKT['4h'] = zz(cut(h1['Close'], '4h', '9h30min', 'last'))
    MKT['30m'] = zz(m30['Close'].dropna())
    b8 = bnk('BTC-USD', '8h', 1000); bd = bnk('BTC-USD', '1d', 1200)
    if len(b8) < 300:
        b = yf.Ticker('BTC-USD'); bh = b.history(start=(pd.Timestamp.now('UTC') - pd.Timedelta(days=700)).strftime('%Y-%m-%d'), interval='1h', auto_adjust=True); bd = b.history(period='3y', interval='1d', auto_adjust=True)
        b8 = cut(bh, '8h', '0h', AG)
    MKT['btc8h'] = zz(b8['Close'])
    bt = (bd['Close'] > bd['Close'].ewm(span=200).mean()).shift(1); bt.index = bt.index.tz_convert('UTC') if bt.index.tz is not None else bt.index.tz_localize('UTC')
    MKT['btcT'] = bt
import fm
def fcast(F, c, k=4):
    """Data-QA review 9 (19 Dec 2026): the app printed a turn price to the cent ('~ 166.48') for a forecast whose direction is right about
    half the time. The engine now gives, for each of the next k turns of the cycle picture, only a ROUGH window: one normal move up or down
    from the last price over that many candles, rounded outward to a round step ('150 to 180'). No single price, no decimals.
    turns = [{grow, n (candles ahead), lo, hi}], sg = normal size of one candle (%), step = rounding step."""
    try:
        f = [F['w0'] if F.get('w0') is not None else F['f'][0]] + list(F['f']); rng = (max(f) - min(f)) or 1.0; ex = []
        for t in range(1, len(f) - 1):
            if f[t] < f[t - 1] and f[t] <= f[t + 1]: ex.append([True, t, f[t]])
            elif f[t] > f[t - 1] and f[t] >= f[t + 1]: ex.append([False, t, f[t]])
        while len(ex) > 1:   # drop the smallest wiggle first, until every swing is at least 2% of the wave's range (same as the chart)
            d = [abs(ex[i][2] - ex[i + 1][2]) for i in range(len(ex) - 1)]; bi = int(np.argmin(d))
            if d[bi] >= 0.02 * rng: break
            del ex[bi:bi + 2]
        c = np.asarray(c, float); c = c[np.isfinite(c) & (c > 0)]; px = float(c[-1]); sg = float(np.std(np.diff(np.log(c[-41:]))))
        turns = []
        for grow, t, _ in ex[:k]:
            rr = WD.rough_range(px, sg, t)
            if rr: turns.append(dict(grow=bool(grow), n=int(t), lo=rr['lo'], hi=rr['hi']))
        if not turns: return None
        return dict(px=float(f'{px:.6g}'), sg=round(100 * sg, 2), step=WD.nice_step(px), turns=turns, kind='rough window, not a price target')
    except Exception: return None
def _sig4(a): return None if a is None or not np.isfinite(a) else float(f'{a:.5g}')
def ind(df, n=120):
    """WOLF chart (owner, 15 Dec 2026: EMA 20/50/200 in their own colours, RSI, MACD and volume inside WOLF, no TradingView needed).
    Standard indicators on the full history, only the last n candles are sent: time, OHLC, volume, EMA 20/50/200, RSI 14, MACD 12/26/9."""
    d = df.dropna(subset=['Close']); c = d['Close']
    if len(c) < 60: return None
    e = {k: c.ewm(span=k, adjust=False).mean() for k in (9, 20, 50, 200)}
    dl = c.diff(); g = dl.clip(lower=0).ewm(alpha=1 / 14, adjust=False).mean(); l = (-dl.clip(upper=0)).ewm(alpha=1 / 14, adjust=False).mean(); rs = 100 - 100 / (1 + g / l.replace(0, np.nan))
    m = c.ewm(span=12, adjust=False).mean() - c.ewm(span=26, adjust=False).mean(); ms = m.ewm(span=9, adjust=False).mean()
    t = d.index[-n:]; ts = [int(pd.Timestamp(x).timestamp()) for x in t]
    col = lambda s_: [_sig4(float(x)) for x in s_.iloc[-n:].values]
    out = dict(t=ts, o=col(d['Open']) if 'Open' in d else None, h=col(d['High']), l=col(d['Low']), c=col(c), e9=col(e[9]), e20=col(e[20]), e50=col(e[50]),
               e200=col(e[200]) if len(c) >= 200 else None, rsi=[None if x is None else round(x, 1) for x in col(rs)], m=col(m), ms=col(ms))
    if 'Volume' in d and float(d['Volume'].iloc[-n:].sum()) > 0: out['v'] = [int(x) if x == x else 0 for x in d['Volume'].iloc[-n:].values]
    return out
def E(df, tf=None, cr=False):
    if not len(df): return None
    r = elc(df['Close'], df['High'], df['Low'], df['Open'] if 'Open' in df else None)
    if r and tf in ('5m', '10m', '15m', '30m', '1h', '2h', '3h', '4h', '1d', '1w', '1M'):   # owner, 15 Dec 2026: WOLF chart on every frame 5m … 1M (TradingView replaced)
        try:
            x = ind(df, 200 if tf in ('1h', '2h', '3h', '4h', '1d') else 120)   # a little history to drag back into
            if x: r['ind'] = x
            if tf == '5m':   # 10-minute chart built from the 5-minute candles
                d10 = df.resample('10min').agg({k: v for k, v in AGV.items() if k in df}).dropna(subset=['Close'])
                x = ind(d10)
                if x: r['ind10'] = x
        except Exception as e: print('ind', tf, e)
    if r and tf:   # cycle forecast, exactly our final TradingView code Mandana_Goertzel (fm.py): price cycle + momentum cycle
        try:
            c = df['Close'].dropna().values; v = vol_of(df['Close'].dropna()); sN = float(v.rolling(100, min_periods=50).std(ddof=0).iloc[-1])
            P = fm.gprice(c); M = fm.gmomentum(c)   # Mandana (ELC-G) Goertzel = the Elcaro-exact line
            if P: r['fmp'] = P
            if M: r['fmm'] = M
            if tf in ('4h', '1d'):   # owner 23 Dec 2026: turn alarm, read on closed candles only (turnalarm.py)
                tn = turnalarm.turn(df, tf, cr)
                if tn: r['turn'] = tn
            if P or M: r['cyc'] = dict(pu=P and P['up'], pn=P and P['nt'], pw=P and P['now'], mu=M and M['up'], mn=M and M['nt'], mw=M and M['now'])
            if P:
                fc = fcast(P, c)
                if fc: r['fc'] = fc
        except Exception as e: print('fm', tf, e)
    return r

import urllib.request
BN = {'SUI20947-USD': 'SUIUSDT'}
def bnk(sym, iv, n=1000):
    """Coin candles straight from Binance (more coins than Yahoo, and the same candles as the live view in the app)."""
    b = BN.get(sym, sym.replace('-USD', '') + 'USDT'); rows = []; end = None
    while len(rows) < n:
        u = f'https://data-api.binance.vision/api/v3/klines?symbol={b}&interval={iv}&limit={min(1000, n - len(rows))}' + (f'&endTime={end}' if end else '')
        for k in range(3):
            try: a = json.load(urllib.request.urlopen(u, timeout=25)); break
            except Exception: a = None; time.sleep(1 + 2 * k)
        if not a: break
        rows = a + rows; end = a[0][0] - 1
        if len(a) < 1000: break
    if not rows: return pd.DataFrame(columns=['Open', 'High', 'Low', 'Close', 'Volume'])
    df = pd.DataFrame([[float(r[1]), float(r[2]), float(r[3]), float(r[4]), float(r[5])] for r in rows], columns=['Open', 'High', 'Low', 'Close', 'Volume'])
    df.index = pd.to_datetime([r[0] for r in rows], unit='ms', utc=True); return df[~df.index.duplicated()]

NO_YAHOO = {'ARB-USD'}   # Yahoo ARB-USD is not Arbitrum (that one is ARB11841-USD there)

DLT = []; ONE_T = {}   # timing only: where the 10 minutes of a full refresh go

def one(sym):
    t0 = time.time()
    try: return one_(sym)
    finally: ONE_T[sym] = time.time() - t0

def one_(sym):
    if sym.endswith('-USD'):
        try:
            if len(bnk(sym, '1d', 5)): return one_bn(sym)
        except Exception: pass
        if sym in NO_YAHOO: return sym, None   # Yahoo's ticker of this name is ANOTHER coin: no data is better than wrong data (25 Dec 2026)
    return one_yf(sym)

def one_bn(sym):
    CRX = True
    try:
        out = {}; SG = {}
        m15, m30, h4, h8, d1, w1, M1 = bnk(sym, '15m', 1000), bnk(sym, '30m', 1300), bnk(sym, '4h', 1500), bnk(sym, '8h', 1300), bnk(sym, '1d', 3000), bnk(sym, '1w', 600), bnk(sym, '1M', 200)
        h1 = bnk(sym, '1h', 1300)
        try:
            m5 = bnk(sym, '5m', 2600); out['5m'] = E(m5.iloc[-1000:], '5m', CRX)   # owner, 15 Dec 2026: 5-minute Mandana Line
            out['10m'] = E(m5.resample('10min').agg(AGV).dropna(), '10m', CRX)   # owner 18 Dec 2026: 10-minute box
        except Exception as e: print('5m', sym, e)
        out['15m'] = E(m15, '15m', CRX); out['30m'] = E(m30, '30m', CRX); out['1h'] = E(h1, '1h', CRX)
        try:   # owner 18 Dec 2026: 2h and 3h boxes too (Binance has 2h; 3h is built from 1h, UTC 00/03/06...)
            out['2h'] = E(bnk(sym, '2h', 1300), '2h', CRX)
            out['3h'] = E(bnk(sym, '1h', 3600).resample('3h', origin='start_day', offset='0h').agg(AGV).dropna(), '3h', CRX)
        except Exception as e: print('2h/3h', sym, e)
        out['4h'] = E(h4, '4h', CRX); out['8h'] = E(h8, '8h', CRX); out['1d'] = E(d1, '1d', CRX); out['1w'] = E(w1, '1w', CRX)
        if len(w1) > 2: out['2w'] = E(w1.resample('2W-MON', label='left', closed='left').agg(AG).dropna(), '2w', CRX)
        out['1M'] = E(M1, '1M', CRX)
        if 'btc8h' in MKT and len(h8) > 300:
            okc = (h8['Close'] > h8['Close'].ewm(span=200).mean()) & MKT['btcT'].reindex(h8.index, method='ffill').fillna(False).astype(bool)
            mk = MKT['btc8h'].copy(); mk.index = mk.index.tz_convert('UTC') if mk.index.tz is not None else mk.index.tz_localize('UTC')
            SG['8h'] = sig(h8['Close'], h8['High'], h8['Low'], '8h', buyz=-1.5, sellz=2.0, stop=0.25, mx=90, mkt=mk, mz=-1.5, ok=okc, op=h8['Open'])
        px = float(m15['Close'].iloc[-1]) if len(m15) else float(d1['Close'].iloc[-1])
        LV = FT = None
        try: LV = levels(d1)
        except Exception: pass
        try:
            cl = d1['Close'].iloc[:-1]; dlt = cl.diff(); up_ = dlt.clip(lower=0).ewm(alpha=0.5, adjust=False).mean(); dn_ = (-dlt.clip(upper=0)).ewm(alpha=0.5, adjust=False).mean()
            FT = dict(rsi2=round(float(100 - 100 / (1 + up_.iloc[-1] / max(dn_.iloc[-1], 1e-12))), 1), dip20=round(float(cl.iloc[-1] / cl.iloc[-20:].max() - 1), 4))
            if len(cl) > 260: FT.update(d200=round(float(cl.iloc[-1] / cl.iloc[-200:].mean() - 1), 4), mom=round(float(cl.iloc[-22] / cl.iloc[-253] - 1), 4), atrp=round(float(((d1['High'] - d1['Low']) / d1['Close']).iloc[-14:].mean()), 4))
        except Exception: pass
        try:
            if LV is not None:
                fin = d1.iloc[:-1]; r = np.diff(np.log(fin['Close'].values[-21:]))
                LV.update(s10=round(float(np.std(r) * np.sqrt(10)), 5), base=round(float(fin['Close'].iloc[-1]), 10), bd=str(fin.index[-1])[:10], s1=round(float(np.std(r)), 5), dbase=round(float(fin['Close'].iloc[-1]), 10), dbd=str(fin.index[-1])[:10],
                          th=round(float(d1['High'].iloc[-1]), 10), tl=round(float(d1['Low'].iloc[-1]), 10))
                f4 = h4.iloc[:-1]; r4 = np.diff(np.log(f4['Close'].values[-41:]))
                LV.update(s4=round(float(np.std(r4)), 5), b4=round(float(f4['Close'].iloc[-1]), 10), b4t=str(f4.index[-1])[:16], b4ts=WD.iso_wall(str(f4.index[-1])[:16], 'UTC'), h4h=round(float(h4['High'].iloc[-1]), 10), h4l=round(float(h4['Low'].iloc[-1]), 10))
                LV['lad'] = ladder(h4)
        except Exception: pass
        for x_ in out.values():
            if x_: x_['hrs'] = '24x7'
        return sym, dict(px=round(px, 10), lv=LV, ft=FT, src='binance', inst='crypto', tf={k: v for k, v in out.items() if v}, sig={k: v for k, v in SG.items() if v})
    except Exception as e:
        return sym, None

def one_yf(sym):
    CRX = sym.endswith('-USD')
    try:
        out = {}; SG = {}
        _t0 = time.time()
        t = yf.Ticker(sym)
        m15 = t.history(period='60d', interval='15m', auto_adjust=True)
        m30 = t.history(period='60d', interval='30m', auto_adjust=True)
        h1 = t.history(start=(pd.Timestamp.now('UTC') - pd.Timedelta(days=700)).strftime('%Y-%m-%d'), interval='1h', auto_adjust=True)
        d1 = t.history(period='max', interval='1d', auto_adjust=True)
        DLT.append(time.time() - _t0)   # timing only (26 Dec 2026): seconds spent in the four main downloads of this name
        cr = sym.endswith('-USD')
        if not cr:   # Yahoo sometimes has no daily candle for a finished session (22 Dec 2026: none for all stocks): built from that day's 15-minute candles
            d1, fd_ = fill_days(d1, m15)
            if fd_: print('day filled', sym, fd_)
        notrade = not WD.instrument(sym.replace('^', ''), sym)['tradable']   # VIX, yields, index levels: a chart, never a trade signal (data-QA review 20)
        out['15m'] = E(m15, '15m', CRX); out['30m'] = E(m30, '30m', CRX)
        try:
            m5 = t.history(period='30d', interval='5m', auto_adjust=True); out['5m'] = E(m5, '5m', CRX)   # owner, 15 Dec 2026: 5-minute Mandana Line
            out['10m'] = E(m5.resample('10min').agg(AGV if 'Volume' in m5 else AG).dropna(), '10m', CRX)   # owner 18 Dec 2026: 10-minute box
        except Exception as e: print('5m', sym, e)
        if not cr and len(m30) and len(m30) > 200: SG['30mb'] = sig(m30['Close'], m30['High'], m30['Low'], '30min', buyz=-1.5, sellz=0.5, stop=0.10, mx=16, op=m30['Open'])   # tier 1 (no market filter)
        if not cr and len(m30) and '30m' in MKT: SG['30m'] = sig(m30['Close'], m30['High'], m30['Low'], '30min', buyz=-1.5, sellz=0.5, stop=0.10, mx=16, mkt=MKT['30m'], mz=-1.5, op=m30['Open'])
        if len(h1):
            off = '0h' if cr else '9h30min'   # stocks: TradingView starts intraday bars at the 09:30 open
            h4 = cut(h1, '4h', off, AG)
            h8 = cut(h1, '8h', off, AG)
            # cycle charts for stocks use extended hours (04:00-20:00 ET, like Elcaro): their future dates then land where Elcaro's do. Signals below keep the tested regular-hours bars.
            hx = h1
            if not cr:
                try:
                    hx = t.history(start=(pd.Timestamp.now('UTC') - pd.Timedelta(days=700)).strftime('%Y-%m-%d'), interval='1h', prepost=True, auto_adjust=True)
                    if len(hx) < len(h1): hx = h1
                except Exception: hx = h1
            out['1h'] = E(hx, '1h', CRX)
            out['4h'] = E(h4 if hx is h1 else cut(hx, '4h', '0h', AGV if 'Volume' in hx else AG), '4h', CRX)
            out['8h'] = E(h8, '8h', CRX)
            for k_, r_ in (('2h', '2h'), ('3h', '3h')):   # owner 18 Dec 2026: 2h and 3h boxes, same hours as the 4h cycle chart
                try: out[k_] = E(cut(h1, r_, off, AG) if hx is h1 else cut(hx, r_, '0h', AGV if 'Volume' in hx else AG), k_, CRX)
                except Exception as e: print(k_, sym, e)
            if cr and 'btc8h' in MKT and len(h8) > 300:   # experimental crypto rule (8h), see tests/RESULTS.md
                h8u = h8.copy(); h8u.index = h8u.index.tz_convert('UTC') if h8u.index.tz is not None else h8u.index.tz_localize('UTC')
                okc = (h8u['Close'] > h8u['Close'].ewm(span=200).mean()) & MKT['btcT'].reindex(h8u.index, method='ffill').fillna(False).astype(bool)
                mk = MKT['btc8h'].copy(); mk.index = mk.index.tz_convert('UTC') if mk.index.tz is not None else mk.index.tz_localize('UTC')
                SG['8h'] = sig(h8u['Close'], h8u['High'], h8u['Low'], '8h', buyz=-1.5, sellz=2.0, stop=0.25, mx=90, mkt=mk, mz=-1.5, ok=okc, op=h8u['Open'])
            if not cr: SG['4hb'] = sig(h4['Close'], h4['High'], h4['Low'], '4h', buyz=-2.0, sellz=1.5, stop=0.20, mx=30, op=h4['Open'])   # tier 2 (no market filter): 57% win, +1.1%
            if not cr and '4h' in MKT: SG['4h'] = sig(h4['Close'], h4['High'], h4['Low'], '4h', buyz=-2.0, sellz=1.5, stop=0.20, mx=30, mkt=MKT['4h'], mz=-1.5, op=h4['Open'])
        if len(d1):
            out['1d'] = E(d1, '1d', CRX)
            out['1w'] = E(d1.resample('W-FRI').agg(AGV if 'Volume' in d1 else AG).dropna(), '1w', CRX)
            out['2w'] = E(d1.resample('2W-FRI').agg(AG).dropna(), '2w', CRX)
            out['1M'] = E(d1.resample('ME').agg(AGV if 'Volume' in d1 else AG).dropna(), '1M', CRX)
        if sym in TPS_ST and len(d1):
            try:
                t9 = tps(d1)
                if t9:
                    n_, w_, a_, wo_, bt_, why_ = TPS_ST[sym]; t9.update(n=n_, win=w_, avg=a_, worst=wo_, bt=bt_, why=why_, no_stop=True, test_kind='past-price test', tz=WD.NY)
                    if t9.get('last'): t9['last']['ts'] = WD.iso_wall(t9['last'].get('at'), WD.NY, '16:00')
                    SG['tps'] = t9
            except Exception as e: print('tps', sym, e)
        if notrade: SG = {}
        # data-QA review 10: the 1h-4h CHART candles of a stock include pre-market and after-hours (04:00-20:00 New York), the model signals do not.
        # hrs says which hours a frame holds, so the app can label it: 'ext' = with pre/after-market, 'reg' = regular session only, '24x7' = coin.
        ext = (not cr) and ('hx' in locals()) and (hx is not h1)
        for k_, x_ in out.items():
            if x_: x_['hrs'] = '24x7' if cr else 'ext' if (ext and k_ in ('1h', '2h', '3h', '4h')) else 'reg'
        px = float(m15['Close'].dropna().iloc[-1]) if len(m15) else (float(d1['Close'].iloc[-1]) if len(d1) else None)
        try: LV = levels(d1) if len(d1) else None
        except Exception: LV = None
        FT = None
        try:   # features for the tested 'chance up' table (see tests/RESULTS.md): RSI(2) and distance below the 20-day high, from finished daily closes
            cl = d1['Close'].dropna()
            if str(cl.index[-1])[:10] >= time.strftime('%Y-%m-%d', time.gmtime()) and not 21 <= time.gmtime().tm_hour: cl = cl.iloc[:-1]   # 23 Dec 2026: the running day was counted as finished here: the page showed RSI(2) 43 and 31 for the same stock
            dlt = cl.diff(); up_ = dlt.clip(lower=0).ewm(alpha=0.5, adjust=False).mean(); dn_ = (-dlt.clip(upper=0)).ewm(alpha=0.5, adjust=False).mean()
            FT = dict(rsi2=round(float(100 - 100 / (1 + up_.iloc[-1] / max(dn_.iloc[-1], 1e-12))), 1), dip20=round(float(cl.iloc[-1] / cl.iloc[-20:].max() - 1), 4))
            if len(cl) > 260:
                FT.update(d200=round(float(cl.iloc[-1] / cl.iloc[-200:].mean() - 1), 4), mom=round(float(cl.iloc[-22] / cl.iloc[-253] - 1), 4),
                          atrp=round(float(((d1['High'] - d1['Low']) / d1['Close']).dropna().iloc[-14:].mean()), 4))
        except Exception: pass
        try:   # tested range levels: sigma of the next 10 trading days from the last 20 daily moves (see tests/RESULTS.md)
            cl = d1['Close'].dropna()
            if str(cl.index[-1])[:10] >= time.strftime('%Y-%m-%d', time.gmtime()): cl = cl.iloc[:-1]   # today's candle is not finished: levels stand on the last finished daily close, so they stay fixed all day
            r = np.diff(np.log(cl.values[-21:]))
            if LV is not None and len(r) >= 15: LV['s10'] = round(float(np.std(r) * np.sqrt(10)), 5); LV['base'] = round(float(cl.iloc[-1]), 6); LV['bd'] = str(cl.index[-1])[:10]
            if LV is not None and len(r) >= 15:   # one-day levels: sigma of one day, and today's high / low so far (to tick levels already reached)
                LV['s1'] = round(float(np.std(r)), 5); LV['dbase'] = LV['base']; LV['dbd'] = LV['bd']
                full = d1.dropna(subset=['Close'])
                if str(full.index[-1])[:10] > LV['bd']: LV['th'] = round(float(full['High'].iloc[-1]), 6); LV['tl'] = round(float(full['Low'].iloc[-1]), 6)
        except Exception: pass
        try:   # 4-hour levels: last finished 4h close and the normal size of one 4h candle
            if LV is not None and len(h1):
                q4 = cut(h1, '4h', '0h' if sym.endswith('-USD') else '9h30min', AG)
                now = pd.Timestamp.now(tz=q4.index.tz) if q4.index.tz is not None else pd.Timestamp.now()
                fin = q4.iloc[:-1] if q4.index[-1] + pd.Timedelta('4h') > now else q4
                r4 = np.diff(np.log(fin['Close'].values[-41:]))
                if len(r4) >= 30:
                    LV['s4'] = round(float(np.std(r4)), 5); LV['b4'] = round(float(fin['Close'].iloc[-1]), 6); LV['b4t'] = str(fin.index[-1].tz_convert('UTC') if fin.index.tz is not None else fin.index[-1])[:16]; LV['b4ts'] = WD.iso_wall(LV['b4t'], 'UTC')
                    if len(fin) < len(q4): LV['h4h'] = round(float(q4['High'].iloc[-1]), 6); LV['h4l'] = round(float(q4['Low'].iloc[-1]), 6)
        except Exception: pass
        try:
            if LV is not None and len(h1): LV['lad'] = ladder(cut(h1, '4h', '0h' if sym.endswith('-USD') else '9h30min', AG))
        except Exception: pass
        return sym, dict(px=round(px, 6) if px else None, lv=LV, ft=FT, inst=WD.instrument(sym.replace('^', '').replace('-USD', ''), sym)['type'], tf={k: v for k, v in out.items() if v}, sig={k: v for k, v in SG.items() if v})
    except Exception as e:
        return sym, None

if __name__ == '__main__':
    syms = [x.strip() for x in open(sys.argv[1]) if x.strip() and not x.startswith('#')]
    res = {}
    T0 = time.time()
    try: market()
    except Exception as e: print('market fail', e)
    T1 = time.time()
    with cf.ThreadPoolExecutor(4) as ex:
        for s, r in ex.map(one, syms):
            if r and r['tf']: res[s.replace('20947', '').replace('-USD', '').replace('^', '')] = dict(sym=s, **r)
    T2 = time.time()
    import os
    try: prev = json.load(open(sys.argv[2]))['items']
    except Exception: prev = {}
    for k, it in res.items():   # keep yesterday's one-day levels when the close barely moved (less than a third of a normal day), so the levels do not jump for nothing
        lv = it.get('lv') or {}; ol = (prev.get(k) or {}).get('lv') or {}
        if lv.get('dbase') and ol.get('dbase') and lv.get('s1') and abs(math.log(lv['dbase'] / ol['dbase'])) < 0.33 * lv['s1'] and abs(lv['s1'] / ol.get('s1', lv['s1']) - 1) < 0.25:
            lv['dbase'] = ol['dbase']; lv['s1'] = ol['s1']; lv['dbd'] = ol.get('dbd', lv['bd'])
    cd = os.path.join(os.path.dirname(sys.argv[2]), 'c'); os.makedirs(cd, exist_ok=True)
    for k, it in res.items():   # big chart arrays go to one small file per symbol (loaded when you open it)
        ch = {f: {a: x.pop(a) for a in ('vh', 'sh', 'hb', 'lb', 'dv', 'pc', 'tr', 'po', 'ph', 'pl', 'fmp', 'fmm', 'fc', 'tm', 'ind', 'ind10') if a in x} for f, x in it['tf'].items()}
        json.dump(ch, open(os.path.join(cd, k + '.json'), 'w'), separators=(',', ':'), allow_nan=False)
    def _clean(o):   # one bad number (NaN / inf) in one symbol must never break the whole file
        if isinstance(o, float): return o if math.isfinite(o) else None
        if isinstance(o, dict): return {k: _clean(v) for k, v in o.items()}
        if isinstance(o, (list, tuple)): return [_clean(v) for v in o]
        return o
    for k in list(res):
        try: json.dumps(res[k], allow_nan=False)
        except ValueError: print('nan cleaned', k); res[k] = _clean(res[k])
    tmpf = sys.argv[2] + '.tmp'   # write to a temp file first: a crash can never leave a half-written elc.json
    json.dump(dict(at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), n=len(res), items=res), open(tmpf, 'w'), separators=(',', ':'), allow_nan=False)
    os.replace(tmpf, sys.argv[2])
    print(len(res), 'of', len(syms))
    try: print('timing: market %.0f s, names %.0f s (downloads %.0f s summed over 4 workers, rest is calculation), writing %.0f s; slowest %s' % (T1 - T0, T2 - T1, sum(DLT), time.time() - T2, ', '.join('%s %.0f' % (k, v) for k, v in sorted(ONE_T.items(), key=lambda x: -x[1])[:5])), flush=True)
    except Exception as e: print('timing', e)
