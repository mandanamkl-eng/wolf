"""Turn alarm (owner, 23 Dec 2026): "when Cycle and Momentum on 4h and daily both turn up from the bottom, ring; both down from the top, ring.
Give the user a signal that it happened, never an order."

state  = +1 when the Cycle chart (fm.gprice) and the Momentum chart (fm.gmomentum) both rise, -1 when both fall, 0 when they disagree.
It is read on CLOSED candles only, so an alarm describes something that has happened and the running candle cannot take it back.
alarm  = the 4h state has just become +1 (or -1) on the last closed 4h candle AND the last closed daily candle has the same state.
Tested point in time (tests/turn_alarm_backtest.py): after an alarm the price was not higher more often than at any moment. The message therefore
says what turned and "take a look"; it never says buy or sell."""
import os
import datetime as _dt
import numpy as np, pandas as pd
import fm

# what followed in the test, for the one line the app shows behind the alarm (stocks: 45 names, Aug 2024 - Dec 2026, next 12 four-hour candles)
TESTED = dict(stocks=dict(up=53, down=51, any=52, n=1037, what='45 stocks, Aug 2024 to Dec 2026'), coins=dict(up=50, down=47, any=47, n=948, what='15 coins, Feb 2025 to Dec 2026'), made='2026-12-23')   # price higher after the next 12 four-hour candles: of 100 alarms / of 100 moments

def state(c):
    c = np.asarray(c, float); c = c[np.isfinite(c)]
    if len(c) < 400: return 0   # the same minimum history as the test
    P = fm.gprice(c); M = fm.gmomentum(c)
    if not P or not M: return 0
    return 1 if (P['up'] and M['up']) else -1 if (not P['up'] and not M['up']) else 0

def _end(ts, tf, cr):
    """When the candle that starts at ts is finished (UTC)."""
    raw = pd.Timestamp(ts); ts = raw.tz_localize('UTC') if raw.tzinfo is None else raw.tz_convert('UTC')
    if tf == '4h':
        e = ts + pd.Timedelta(hours=4)
        if not cr:   # a stock day ends at 16:00 New York, so its last 4h candle is shorter
            ny = ts.tz_convert('America/New_York'); close = ny.normalize() + pd.Timedelta(hours=16)
            if ny < close: e = min(e, close.tz_convert('UTC'))
        return e
    if cr: return ts.normalize() + pd.Timedelta(days=1)
    day = raw.date() if raw.tzinfo is None else raw.tz_convert('America/New_York').date()   # a daily stock candle is labelled with its New York day
    return (pd.Timestamp(day).tz_localize('America/New_York') + pd.Timedelta(hours=16)).tz_convert('UTC')

def turn(df, tf, cr, now=None):
    """{'s': state on the last closed candle, 'prev': state one closed candle earlier, 'at': start of that candle (UTC, minute)} or None."""
    try:
        c = df['Close'].dropna()
        if len(c) < 402: return None
        now = pd.Timestamp(now) if now is not None else pd.Timestamp.now('UTC')
        now = now.tz_localize('UTC') if now.tzinfo is None else now.tz_convert('UTC')
        if _end(c.index[-1], tf, cr) > now: c = c.iloc[:-1]   # the running candle is not counted
        v = c.values; ix = c.index[-1]; ix = ix.tz_localize('UTC') if ix.tzinfo is None else ix.tz_convert('UTC')
        return dict(s=int(state(v)), prev=int(state(v[:-1])), at=ix.strftime('%Y-%m-%d %H:%M'))
    except Exception as e:
        print('turn', tf, type(e).__name__, e); return None

def ai_names():
    """The project's AI stock list (ai_symbols.txt, the same file the AI meter uses)."""
    try: return set(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ai_symbols.txt')).read().split())
    except Exception: return set()

def msgs(items, sent, base='https://mandanamkl-eng.github.io/wolf/trade/'):
    """[(key, push message)] for every symbol whose 4h state has just turned with the daily state behind it. One per turn: the key carries the candle."""
    out = []; AI = ai_names()
    for t, it in (items or {}).items():
        tf = it.get('tf') or {}; a = (tf.get('4h') or {}).get('turn'); d = (tf.get('1d') or {}).get('turn')
        if not a or not d or a['s'] == 0 or a['s'] == a['prev'] or d['s'] != a['s']: continue
        way = 'up' if a['s'] > 0 else 'down'; k = f"{t}|turn|{way}|{a['at']}"
        if k in sent: continue
        grp = 'coin' if it.get('inst') == 'crypto' or it.get('src') == 'binance' or str(it.get('sym') or t).endswith('-USD') else 'ai' if t in AI else None   # owner 25 Dec 2026: the alarm covers the AI stocks and the coins (and a phone's own watchlist)
        out.append((k, dict(kind='look', turn=way, sym=t, grp=grp, title=f"{'🌙↗' if way == 'up' else '🌙↘'} {t}: Cycle and Momentum turned {way}",
                            body=f"4h and daily, on closed candles. Take a look. Not a {'buy' if way == 'up' else 'sell'} signal.", url=f"{base}?turn={way}#{t}")))
    return out
