"""A daily candle that Yahoo left out, built from the same day's intraday candles.
Found 23 Dec 2026: Yahoo had no daily candle of 22 Dec for any of 109 stocks (a day later still missing), so RSI(2), the averages and the daily rules stood one session behind:
NVDA showed RSI(2) 93 from Monday's 141.44 while it had closed at 134.91 on Tuesday. The last regular candle and the official close differ by 0.02% in the middle case (tests/close_gap_check.py)."""
import pandas as pd
NY = 'America/New_York'
def fill_days(d, h, now=None):
    """d = daily candles (Yahoo), h = intraday candles (1h or shorter) of the same stock. Returns (d with the missing finished sessions added, list of added dates)."""
    if d is None or h is None or len(d) < 5 or not len(h): return d, []
    now = (now or pd.Timestamp.now('UTC')).tz_convert(NY)
    x = h.dropna(subset=['Close']); ix = x.index.tz_convert(NY) if x.index.tz is not None else x.index.tz_localize('UTC').tz_convert(NY)
    m = ix.hour * 60 + ix.minute; k = (m >= 570) & (m < 960); x = x[k]; ix = ix[k]
    if not len(x): return d, []
    c = d['Close'].dropna(); have = {str(t)[:10] for t in c.index}; first = str(c.index[0])[:10]; rows = {}; add = []
    for day, g in x.groupby(ix.strftime('%Y-%m-%d')):
        if day in have or day < first: continue
        t = g.index.tz_convert(NY); open_ok = t[0].hour * 60 + t[0].minute == 570; end = t[-1].hour * 60 + t[-1].minute
        if not open_ok or end < 720: continue                                    # a day with holes at the start or the end is not a day (12:30 = last hour of a half day)
        if day == str(now)[:10] and now.hour * 60 + now.minute < 975: continue    # today's session is not finished (16:15 New York)
        z = pd.Timestamp(day); z = z.tz_localize(d.index.tz) if d.index.tz is not None else z
        r = dict(Open=float(g['Open'].iloc[0]), High=float(g['High'].max()), Low=float(g['Low'].min()), Close=float(g['Close'].iloc[-1]))
        if 'Volume' in d and 'Volume' in g: r['Volume'] = float(g['Volume'].sum())
        rows[z] = r; add.append(day)
    if not add: return d, []
    n = pd.DataFrame.from_dict(rows, orient='index'); n.index = pd.DatetimeIndex(n.index)
    out = pd.concat([d[~d.index.isin(n.index)], n]).sort_index()
    return out[[q for q in d.columns if q in out]], add

def fill_many(D, period='5d', yf=None, now=None):
    """Same for a whole list (m4.py): D = {ticker: daily candles, index without time zone}. Asks for intraday candles only when SPY shows that a finished session is missing."""
    if yf is None: import yfinance as yf
    spy = yf.Ticker('SPY').history(period=period, interval='1h', auto_adjust=True)
    x = next(iter(D.values()), None)
    if x is None or not len(spy): return D, {}
    probe = x.iloc[-10:-5]; _, days = fill_days(probe, spy, now) if len(probe) >= 5 else (None, [])   # finished sessions of the last days, seen from candles before them
    need = [t for t, d in D.items() if any(day > str(d.index[-6])[:10] and day not in {str(i)[:10] for i in d.index[-10:]} for day in days)]
    done = {}
    for i in range(0, len(need), 200):
        b = need[i:i + 200]; h = yf.download([t if t != 'VIX' else '^VIX' for t in b], period=period, interval='1h', auto_adjust=True, group_by='ticker', threads=True, progress=False)
        for t in b:
            try:
                n, a = fill_days(D[t], h[t if t != 'VIX' else '^VIX'], now)
                if a: D[t] = n; done[t] = a
            except Exception as e: print('fill', t, type(e).__name__)
    return D, done
