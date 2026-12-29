# -*- coding: utf-8 -*-
"""Sell reminders for a person who bought (owner, 28 Dec 2026: "when they buy, the system must remind them to sell", also with the app closed).
The app sends them in each phone's "own" list, so the push worker needs no change:
  S|SYM|<last selling time, ms, base36; 0 = none>   px = buy price, tp / sl = % or empty, wx = the trade follows a WOLF signal
  Q|SYM|<end of the buy time, ms, base36>           "Did you buy it?"
  M|DAILY|0                                         one message each morning (daily() below); no entry = no message
What was sent is kept in the phone's "fired" list as <id>|<event>|<time base36> (the worker keeps a key as long as its id is in the list).
Events: tp target, sl stop, end last time, wolf = WOLF's own SELL alert (these four say "sell now"), soon = sell today, rep = the one repeat, q = the question.
Nobody gets two messages for one event: hold() and mark() are asked by the senders of WOLF's own alerts."""
import datetime as dt, urllib.parse
from zoneinfo import ZoneInfo
import wolfdata as W
APP = 'https://mandanamkl-eng.github.io/wolf/trade/'
UTC = dt.timezone.utc; OSLO = ZoneInfo('Europe/Oslo'); LON = ZoneInfo('Europe/London'); NYC = ZoneInfo('America/New_York')
# London Stock Exchange: closed days and 12:30 closes. Add the next year each December.
LSE_HOLIDAYS = {'2026-12-25', '2026-12-28', '2027-01-01', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30', '2027-12-27', '2027-12-28'}
LSE_EARLY = {'2026-12-24', '2026-12-31', '2027-12-24', '2027-12-31'}
NOW_EV = ('tp', 'sl', 'end', 'wolf')
SOON, END, REPEAT, SAME = 180, 10, 120, 24 * 3600   # trading minutes before the last time, 'last time is here', repeat after; one event = within 24 hours

def b36(n):
    s = ''; n = int(n)
    while n: n, r = divmod(n, 36); s = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + s
    return s or '0'
def parse(o):
    """(kind, symbol, time or None) of an S or Q entry, else None."""
    p = str((o or {}).get('id') or '').split('|')
    if len(p) != 3 or p[0] not in ('S', 'Q'): return None
    try: ms = int(p[2], 36)
    except ValueError: return None
    try: return p[0], o['t'], dt.datetime.fromtimestamp(ms / 1000, UTC) if ms else None
    except (OverflowError, OSError, ValueError, KeyError): return None
def span(sym, day):
    """Opening and closing time (UTC) of the exchange of a stock on a calendar day, or None."""
    d = day.isoformat()
    if day.weekday() >= 5: return None
    if sym.endswith('.L'):
        if d in LSE_HOLIDAYS: return None
        z, o, c = LON, (8, 0), (12, 30) if d in LSE_EARLY else (16, 30)
    else:
        if d in W.NY_HOLIDAYS: return None
        z, o, c = NYC, (9, 30), (13, 0) if d in W.NY_EARLY else (16, 0)
    return tuple(dt.datetime(day.year, day.month, day.day, *x, tzinfo=z).astimezone(UTC) for x in (o, c))
def today(sym, now): return span(sym, now.astimezone(LON if sym.endswith('.L') else NYC).date())
def is_open(sym, now, coin=False):
    if coin: return True
    s = today(sym, now); return bool(s and s[0] <= now < s[1])
def tmin(sym, a, b, coin=False):
    """Trading minutes from a to b (0 when b is not after a). Counting stops at 10 days: only 'little' or 'much' matters here."""
    if b <= a: return 0
    if coin: return (b - a).total_seconds() / 60
    n = 0.0; day = a.astimezone(NYC).date()
    for i in range(-1, 11):
        s = span(sym, day + dt.timedelta(days=i))
        if s: n += max(0, (min(b, s[1]) - max(a, s[0])).total_seconds() / 60)
    return n
def fired_at(s, o):
    """{event: time} of one entry, from the phone's fired list."""
    out = {}; pre = o['id'] + '|'
    for k in s.get('fired') or []:
        if str(k).startswith(pre):
            q = str(k)[len(pre):].split('|')
            try: out[q[0]] = dt.datetime.fromtimestamp(int(q[1], 36) / 1000, UTC)
            except (IndexError, ValueError): pass
    return out
def key(o, ev, now): return f"{o['id']}|{ev}|{b36(now.timestamp() * 1000)}"
def num(a): return f'{a:,.2f}' if a >= 1 else f'{a:.4g}'
def clock(t): return t.astimezone(OSLO).strftime('%H:%M') + ' Oslo time'
WHY = {'tp': 'price', 'sl': 'stop', 'end': 'time', 'soon': 'time', 'wolf': 'wolf'}   # &w= in the address: the app repeats the reason of the message, also when the price has moved on
def _msg(o, title, body, ev=None): return dict(title=title, body=body, kind='rem', sym=o['t'], url=f"{APP}?rem={urllib.parse.quote(o['id'], safe='')}" + (f'&w={WHY[ev]}' if ev else ''))
DONE = ' Already sold? Open WOLF and tap I sold it.'

def _live(o, at): return [e for e, on in (('tp', o.get('tp')), ('sl', o.get('sl')), ('end', at), ('wolf', o.get('wx'))) if on]   # reasons not put away with "Not now"
def due(s, now, price, coin=lambda t: False):
    """[(keys, message or None)] for one phone. price(sym) = a fresh price or None. A None message = only remember (WOLF's own SELL already said it)."""
    out = []; own = s.get('own') or []; E = [(o, parse(o)) for o in own]; bought = {p[1] for _, p in E if p and p[0] == 'S'}
    early = (said(s, now) or []) if now.astimezone(OSLO).hour < 12 else []   # the morning message has just named these: 'sell today' and the repeat stay quiet until noon
    for o, p in E:
        if not p: continue
        kind, t, at = p; f = fired_at(s, o); c = coin(t)
        if kind == 'Q':
            if at is None or 'q' in f or t in bought or not at + dt.timedelta(minutes=30) <= now <= at + dt.timedelta(hours=24) or not 8 <= now.astimezone(OSLO).hour < 21: continue
            out.append(([key(o, 'q', now)], _msg(o, f'❓ Did you buy {t}?', 'If yes, WOLF reminds you when to sell. Tap to answer.'))); continue
        if not is_open(t, now, c): continue   # nobody can sell while the exchange is closed: it rings at the open if it still holds
        x = price(t); b = o.get('px'); r = (x / b - 1) * 100 if x and b else None; new = []
        if r is not None and o.get('tp') and 'tp' not in f and r >= o['tp']:
            new.append(('tp', f'🔔 Sell {t} now', f"It reached your price {num(b * (1 + o['tp'] / 100))} (now about {num(x)}).{DONE}"))
        if r is not None and o.get('sl') and 'sl' not in f and r <= -o['sl']:
            new.append(('sl', f'🔔 Sell {t} now', f"It fell to your stop price {num(b * (1 - o['sl'] / 100))} (now about {num(x)}).{DONE}"))
        if at and 'end' not in f:
            left = tmin(t, now, at, c); stop = at if c else min(at, today(t, now)[1])
            if left <= END: new.append(('end', f'🔔 Time to sell {t}', f'The time is up: sell whatever the price is.{DONE}'))
            elif 'soon' not in f and left <= SOON and left <= (stop - now).total_seconds() / 60 + 0.01:   # all that is left lies in today's session
                new.append(('soon', f'🔔 Sell {t} today', f'Today is the last day to sell: before {clock(stop)}.{DONE}'))
        w = f.get('wolf'); heard = w and (now - w).total_seconds() < SAME
        if new:
            hard = [n for n in new if n[0] != 'soon']; sold = any(e in f and (now - f[e]).total_seconds() < SAME for e in NOW_EV)
            loud = [n for n in hard if not (heard or w and n[0] in ('tp', 'sl'))]   # once WOLF's SELL for this trade went out, its price and stop stay quiet for good; the last time still speaks a day later
            n = (loud or hard or new)[0]; quiet = not loud if hard else sold or t in early   # one message a run; 'today' is no news after 'now'
            out.append(([key(o, e, now) for e, _, _ in new], None if quiet else _msg(o, n[1], n[2], n[0])))
            if hard: continue
        # the one repeat: still in the list 2 trading hours after the newest 'sell now', and that reason was not put away with "Not now"
        live = {e: a for e, a in f.items() if e in _live(o, at) and not (w and e in ('tp', 'sl') and a > w)}
        if live and 'rep' not in f:
            e, a = max(live.items(), key=lambda q: q[1])
            if tmin(t, a, now, c) >= REPEAT:
                why = {'tp': 'It reached your price', 'sl': 'It fell to your stop price', 'end': 'The time is up', 'wolf': 'WOLF sent a SELL for it'}[e]
                if t in early: continue   # not lost: it comes after noon
                out.append(([key(o, 'rep', now)], _msg(o, f'🔔 Reminder: sell {t}', f'{why}, and it is still in your list.{DONE}', e)))
    return out

# ---- the morning message (28 Dec 2026): one a day at 08:00 Oslo when the US market opens that day, only for a phone that asked for it
MORNING = 'M|DAILY|0'; FROM, TILL = 8, 10   # Oslo hours; a round missed at 08:00 is made up until 10:00, later it is no morning message any more
def wants(s): return any(str((o or {}).get('id') or '') == MORNING for o in s.get('own') or [])
def morning(now): return FROM <= now.astimezone(OSLO).hour < TILL and span('SPY', now.astimezone(OSLO).date()) is not None
def last_close(sym, now):
    """The newest close of the exchange of a stock that lies before now."""
    d = now.astimezone(NYC).date()
    for i in range(0, 12):
        s = span(sym, d - dt.timedelta(days=i))
        if s and s[1] <= now: return s[1]
def said(s, now):
    """Names in today's morning message, or None when none was made yet. Key: M|DAILY|0|<Oslo date>|<names to sell>."""
    pre = f"{MORNING}|{now.astimezone(OSLO).date().isoformat()}|"
    for k in s.get('fired') or []:
        if str(k).startswith(pre): return [x for x in str(k)[len(pre):].split(',') if x]
def _some(L): return ', '.join(L) if len(L) < 4 else f"{', '.join(L[:3])} and {len(L) - 3} more"
def buys(feed, now):
    """Names a rule says Buy for at this moment, or None when the file is missing or older than the last US session. feed = data/dips.json, part check: {at, buy: [{sym, until}]}; check.at moves only after a check that worked, 30 to 8 minutes before the close (the file's own at moves also when it failed)."""
    t = lambda x: dt.datetime.fromisoformat(str(x).replace('Z', '+00:00'))
    try:
        c = feed['check']
        if t(c['at']) < last_close('SPY', now) - dt.timedelta(minutes=45): return None
        return [b['sym'] for b in c['buy'] if t(b['until']) > now]
    except (KeyError, TypeError, ValueError): return None
def daily(s, now, last, feed, coin=lambda t: False):
    """(key, message or None) or None. last(sym) = price of the last session or None. A None message = this morning was already said by another message."""
    if not wants(s) or not morning(now) or said(s, now) is not None: return None
    day = now.astimezone(OSLO).date(); S = [(o, *parse(o)[1:]) for o in s['own'] if (parse(o) or ('',))[0] == 'S']; sell, told, blind, watch = [], False, False, []
    add = lambda L, t: t in L or L.append(t)
    for o, t, at in S:
        c = coin(t); x = last(t); b = o.get('px'); r = (x / b - 1) * 100 if x and b else None; f = fired_at(s, o); ses = today(t, now)
        if not (at or o.get('tp') or o.get('sl') or o.get('wx')): continue   # everything answered with "Not now": nothing to watch, nothing to say
        why = bool(r is not None and (o.get('tp') and r >= o['tp'] or o.get('sl') and r <= -o['sl'])) or any(e in f for e in _live(o, at))
        if at: why = why or (at.astimezone(OSLO).date() <= day if c else bool(ses) and tmin(t, max(ses[1], now), at) == 0)
        if any(a.astimezone(OSLO).date() == day for e, a in f.items() if e != 'q'): told = True   # its own message came this morning
        elif why and (c or ses): add(sell, t)   # on a closed exchange (London on a day only New York trades) nobody can sell
        else: add(watch, t)
        if x is None and (o.get('tp') or o.get('sl')): blind = True
    q = any('q' in f and f['q'].astimezone(OSLO).date() == day for f in [fired_at(s, o) for o in s['own'] if (parse(o) or ('',))[0] == 'Q'])
    B = buys(feed, now); k = f"{MORNING}|{day.isoformat()}|{','.join(sell)[:80]}"
    m = lambda title, body: (k, dict(title=title, body=body, kind='rem', sym=None, url=f"{APP}?rem={urllib.parse.quote(MORNING, safe='')}"))
    if sell:
        t = sell[0]; o = today(t, now)
        return m(f'🔔 You have something to sell today: {_some(sell)}', f'The market opens at {clock(o[0])}. Tap to see why.' if len(sell) == 1 and not coin(t) and o and o[0] > now else 'Tap to see why.')
    if B: return m('🛒 There is something to buy', 'Tap to see it.')
    if told or q: return k, None   # it had a sell message or the question already: never "nothing to do" beside it
    if blind or B is None: return m('WOLF could not check today', 'The prices or signals did not arrive. Open WOLF later to look again.')
    # "now", not "today": the rules decide shortly before the US close, so a buy or a sale can still come today
    return m('☀️ Nothing to do now', f"{f'WOLF watches {_some(watch)} for you. ' if watch else ''}If that changes today, WOLF tells you.")

def _mine(s, m): return [o for o in s.get('own') or [] if (parse(o) or ('',))[0] == 'S' and o['t'] == m.get('sym')]
def _single(s, t): return sum(t in str(p).split('|')[:2] for p in s.get('pos') or []) < 2   # two open trades in one name: a SELL cannot be told apart in the reminder list, so both may speak (rather twice than never)
def _held(s, m, pid): return isinstance(s.get('pos'), list) and pid in s['pos']
def hold(s, m, pid=None, now=None):
    """True = this phone already heard it from its sell reminder: WOLF's SELL for a trade it holds, or near stop / near target."""
    now = now or dt.datetime.now(UTC); near = str(m.get('title') or '').startswith(('🎯 Near target', '⚠️ Near stop'))
    if not (near or m.get('kind') == 'sell') or not _held(s, m, pid or m.get('pid')) or not _single(s, m.get('sym')): return False
    return any(e in f and (near or (now - f[e]).total_seconds() < SAME) for o in _mine(s, m) for f in [fired_at(s, o)] for e in NOW_EV)
def mark(s, m, now=None):
    """Keys to store after WOLF's SELL went to a phone that holds the trade."""
    now = now or dt.datetime.now(UTC)
    if m.get('kind') != 'sell' or not _held(s, m, m.get('pid')) or not _single(s, m.get('sym')): return []
    return [key(o, 'wolf', now) for o in _mine(s, m) if 'wolf' not in fired_at(s, o)]
def store(url, key_, sid, keys, opener=None):
    import json, urllib.request
    if not keys: return
    try: (opener or urllib.request.urlopen)(urllib.request.Request(url.rstrip('/') + '/fired', data=json.dumps({'id': sid, 'keys': keys}).encode(), method='POST', headers={'X-Key': key_, 'User-Agent': 'wolf-engine', 'Content-Type': 'application/json'}), timeout=20)
    except Exception as e: print('reminder memory fail', type(e).__name__)
