"""Turn alarm (owner, 23 Dec 2026): "when Cycle and Momentum on 4h and daily both turn up from the bottom, ring; both down from the top, ring.
Give the user a signal that it happened, never an order."

state  = +1 when the Cycle chart (fm.gprice) and the Momentum chart (fm.gmomentum) both rise, -1 when both fall, 0 when they disagree.
It is read on CLOSED candles only, so an alarm describes something that has happened and the running candle cannot take it back.
alarm  = the 4h state has just become +1 (or -1) on the last closed 4h candle AND the last closed daily candle has the same state.
Tested point in time (tests/turn_alarm_backtest.py): after an alarm the price was not higher more often than at any moment. The message therefore
says what turned and "take a look"; it never says buy or sell.

Yellow line (owner, 28 Dec 2026: "MU is turning up on 4h and daily, I mean the yellow volume line, with its sigma"): the VOL line itself, not
the two forecasts above. It rings when the line has just turned so that 4h and daily now go the same way, on closed candles, with the sigma of
both. Only AI stocks and coins (owner 28 Dec 2026, for now): a turn that starts 1 sigma or more from the middle; of those on a phone's own watchlist every turn.
One run sends each phone ONE message with all names in it.

From low (owner, 29 Dec 2026: "4h turns up from the bottom while daily goes up, that is very important; follow 1h too"): two kinds of their own in the
record, both only up and only when the turn starts 1 sigma or more below the middle: 'low4' = 4h just turned up, daily rises; 'low1' = 1h just
turned up while 4h AND daily already rise. Counted on 26 weeks (June to Dec 2026, 47 AI stocks, 33 coins): low1 about 20 names in 11 messages a week.
What followed after 24 hours was no clear edge, so it stays information."""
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
    if tf == '1h': return ts + pd.Timedelta(hours=1)
    if tf == '4h':
        e = ts + pd.Timedelta(hours=4)
        if not cr:   # a stock day ends at 16:00 New York, so its last 4h candle is shorter
            ny = ts.tz_convert('America/New_York'); close = ny.normalize() + pd.Timedelta(hours=16)
            if ny < close: e = min(e, close.tz_convert('UTC'))
        return e
    if cr: return ts.normalize() + pd.Timedelta(days=1)
    day = raw.date() if raw.tzinfo is None else raw.tz_convert('America/New_York').date()   # a daily stock candle is labelled with its New York day
    return (pd.Timestamp(day).tz_localize('America/New_York') + pd.Timedelta(hours=16)).tz_convert('UTC')

def yellow(v):
    """The yellow line on closed candles: s = way now, p = way one candle earlier, z = its sigma now, z0 = its sigma one candle earlier (where a fresh turn began)."""
    y = fm.hvv(v[-400:]); sd = lambda a: float(np.std(a[-100:])); a, b = sd(y), sd(y[:-1])   # sigma over 100 candles, like the chart
    if not np.isfinite(y[-103:]).all() or not a or not b: return None
    return dict(s=1 if y[-1] > y[-2] else -1, p=1 if y[-2] > y[-3] else -1, z=round(float(y[-1]) / a, 2), z0=round(float(y[-2]) / b, 2))

def turn(df, tf, cr, now=None):
    """{'s': state on the last closed candle, 'prev': state one closed candle earlier, 'at': start of that candle (UTC, minute)} or None."""
    try:
        c = df['Close'].dropna()
        if len(c) < 402: return None
        now = pd.Timestamp(now) if now is not None else pd.Timestamp.now('UTC')
        now = now.tz_localize('UTC') if now.tzinfo is None else now.tz_convert('UTC')
        if _end(c.index[-1], tf, cr) > now: c = c.iloc[:-1]   # the running candle is not counted
        v = c.values; ix = c.index[-1]; ix = ix.tz_localize('UTC') if ix.tzinfo is None else ix.tz_convert('UTC')
        r = dict(**(dict(s=int(state(v)), prev=int(state(v[:-1]))) if tf != '1h' else {}), at=ix.strftime('%Y-%m-%d %H:%M'), end=_end(c.index[-1], tf, cr).strftime('%Y-%m-%dT%H:%M:%SZ'))
        y = yellow(v)
        if y: r['y'] = y
        return r
    except Exception as e:
        print('turn', tf, type(e).__name__, e); return None

def ai_names():
    """The project's AI stock list (ai_symbols.txt, the same file the AI meter uses)."""
    try: return set(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ai_symbols.txt')).read().split())
    except Exception: return set()

def _grp(t, it, AI):
    return 'coin' if it.get('inst') == 'crypto' or it.get('src') == 'binance' or str(it.get('sym') or t).endswith('-USD') else 'ai' if t in AI else None

def SIG(z): z = round(z, 1); return f"{'+' if z > 0 else '−' if z < 0 else ''}{abs(z):.1f}σ"
FRESH1 = 2 * 3600   # the same for a 1h candle
FRESH = 6 * 3600   # a candle that closed longer ago is no news any more (first run after a stop or a holiday)

def yellow_turns(items, sent, now=None):
    """[(keys, entry)] for every name whose yellow line has just begun to go the same way on 4h and daily. A key belongs to one turned candle, so nothing comes twice."""
    out = []; AI = ai_names(); now = pd.Timestamp(now) if now is not None else pd.Timestamp.now('UTC')
    for t, it in (items or {}).items():
        tf = it.get('tf') or {}; q = [(k, (tf.get(k) or {}).get('turn') or {}) for k in ('4h', '1d')]
        if any(not x.get('y') or not x.get('end') for _, x in q): continue
        s = q[0][1]['y']['s']; g = _grp(t, it, AI)
        if not g: continue   # owner 28 Dec 2026: for now only coins and AI stocks, up and down
        if q[1][1]['y']['s'] != s: continue
        h = (tf.get('1h') or {}).get('turn') or {}; hy = h.get('y') or {}; hk = f"{t}|vol|1h|{h.get('at')}"
        low1 = s > 0 and hy.get('s') == 1 and hy.get('p') == -1 and hy.get('z0', 0) <= -1 and h.get('end') and (now - pd.Timestamp(h['end'])).total_seconds() <= FRESH1 and hk not in sent
        new = [(k, x) for k, x in q if x['y']['p'] != s and (now - pd.Timestamp(x['end'])).total_seconds() <= FRESH and f"{t}|vol|{k}|{x['at']}" not in sent]
        if not new:
            if low1: out.append(([hk], dict(sym=t, way=s, z1=hy['z'], z4=q[0][1]['y']['z'], zd=q[1][1]['y']['z'], new=['1h'], grp=g, far=True, kind='low1')))
            continue
        low4 = s > 0 and any(k == '4h' and x['y']['z0'] <= -1 for k, x in new)
        far = any(-s * x['y']['z0'] >= 1 for _, x in new); a, d = (x['y']['z'] for _, x in q)
        out.append(([f"{t}|vol|{k}|{x['at']}" for k, x in new] + ([hk] if low1 else []), dict(sym=t, way=s, z4=a, zd=d, new=[k for k, _ in new], grp=g if far else None, far=far, kind='low4' if low4 else 'yellow')))
    return out

# for a reader who does not know the chart
WHAT = 'The yellow line (Momentum chart) shows how fast the price is moving. σ = how far it is from normal: below 0 is low, above 0 is high.'

def yellow_message(L, base='https://mandanamkl-eng.github.io/wolf/trade/'):
    """One message for one phone. Title and first line are all a locked phone shows: plain words, no sigma (owner's rule for beginners, 29 Dec 2026).
    The sigmas follow under it, for the alert list in the app."""
    if not L: return None
    ar = lambda e: '↗' if e['way'] > 0 else '↘'
    rank = {'low4': 0, 'low1': 1}; L = sorted(L, key=lambda e: (not e.get('mine'), rank.get(e.get('kind'), 2), -abs(e['z4']) - abs(e['zd'])))   # own watchlist first, then a turn up from low, then the strongest
    sig = lambda e: (f"1h {SIG(e['z1'])}, " if 'z1' in e else '') + f"4h {SIG(e['z4'])}, Daily {SIG(e['zd'])}"; low = lambda e: e.get('kind') in rank and e['way'] > 0   # from low is only ever a turn up
    if len(L) == 1:
        e = L[0]; up = e['way'] > 0; w = 'up' if up else 'down'; g = 'rising' if up else 'falling'
        # the first line names Momentum, because a short title no longer does; one sentence, since a phone shows only the first
        line = f"Momentum just turned {w} on 1-hour, 4-hour and daily were already {g}." if e['new'] == ['1h'] else f"Momentum just turned {w} on both 4-hour and daily." if len(e['new']) == 2 else \
               f"Momentum just turned {w} on {'4-hour' if e['new'] == ['4h'] else 'daily'}, {'daily' if e['new'] == ['4h'] else '4-hour'} was already {g}."
        return dict(kind='look', turn=w, sym=e['sym'], title=f"🌙{ar(e)} {e['sym']}: {f'turned {w} from low' if low(e) else f'momentum turned {w}'}",
                    body=f"{line}\nYellow line now: {sig(e)}.\n{WHAT} Information, not a {'buy' if up else 'sell'} signal. You decide.", url=f"{base}#{e['sym']}")
    n = [f"{e['sym']} {ar(e)}" for e in L]; k = sum(map(low, L)); up = sum(e['way'] > 0 for e in L); dn = len(L) - up
    # an iPhone shows about 34 characters of a title (29 Dec 2026): the count and the way there, the names in the first line
    ttl = f"turned: {up} up, {dn} down" if up and dn else f"turned {'up' if up else 'down'}"
    line = f"{', '.join(n[:3])}{f' +{len(n) - 3} more' if len(n) > 3 else ''}: Momentum on 4-hour and daily{f' ({k} from low)' if k else ''}."
    return dict(kind='look', turn='both', sym=None, title=f"🌙 {len(L)} names {ttl}",
                body=f"{line}\n" + '\n'.join(f"{e['sym']} {ar(e)}{' from low' if low(e) else ''}: {sig(e)}" for e in L) + f'\nThe yellow line goes the same way on 4-hour and daily. {WHAT} Information, not a buy or sell signal. You decide.', url=base)

def msgs(items, sent, base='https://mandanamkl-eng.github.io/wolf/trade/'):
    """[(key, push message)] for every symbol whose 4h state has just turned with the daily state behind it. One per turn: the key carries the candle."""
    out = []; AI = ai_names()
    for t, it in (items or {}).items():
        tf = it.get('tf') or {}; a = (tf.get('4h') or {}).get('turn'); d = (tf.get('1d') or {}).get('turn')
        if not a or not d or a['s'] == 0 or a['s'] == a['prev'] or d['s'] != a['s']: continue
        way = 'up' if a['s'] > 0 else 'down'; k = f"{t}|turn|{way}|{a['at']}"
        if k in sent: continue
        if any((x.get('y') or {}).get('s', a['s']) != a['s'] for x in (a, d)): continue   # 28 Dec 2026: never "turned up" while the yellow line itself still falls
        grp = _grp(t, it, AI)   # owner 25 Dec 2026: the alarm covers the AI stocks and the coins (and a phone's own watchlist)
        out.append((k, dict(kind='look', turn=way, sym=t, grp=grp, title=f"{'🌙↗' if way == 'up' else '🌙↘'} {t}: Cycle and Momentum {way}",
                            body=f"Both have now turned {way} on 4-hour, daily points {way} too. Information, not a {'buy' if way == 'up' else 'sell'} signal. You decide.", url=f"{base}?turn={way}#{t}")))
    return out
