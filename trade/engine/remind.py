# -*- coding: utf-8 -*-
"""Sell reminders for a person who bought (owner, 28 Dec 2026: "when they buy, the system must remind them to sell", also with the app closed).
The app sends them in each phone's "own" list, so the push worker needs no change:
  S|SYM|<last selling time, ms, base36; 0 = none>   px = buy price, tp / sl = % or empty, wx = the trade follows a WOLF signal
  Q|SYM|<end of the buy time, ms, base36>           "Did you buy it?"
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

def due(s, now, price, coin=lambda t: False):
    """[(keys, message or None)] for one phone. price(sym) = a fresh price or None. A None message = only remember (WOLF's own SELL already said it)."""
    out = []; own = s.get('own') or []; E = [(o, parse(o)) for o in own]; bought = {p[1] for _, p in E if p and p[0] == 'S'}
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
        w = f.get('wolf'); said = w and (now - w).total_seconds() < SAME
        if new:
            hard = [n for n in new if n[0] != 'soon']; sold = any(e in f and (now - f[e]).total_seconds() < SAME for e in NOW_EV)
            n = (hard or new)[0]; quiet = said if hard else sold   # one message a run; 'today' is no news after 'now'
            out.append(([key(o, e, now) for e, _, _ in new], None if quiet else _msg(o, n[1], n[2], n[0])))
            if hard: continue
        # the one repeat: still in the list 2 trading hours after the newest 'sell now', and that reason was not put away with "Not now"
        live = {e: a for e, a in f.items() if e in NOW_EV and {'tp': o.get('tp'), 'sl': o.get('sl'), 'end': at, 'wolf': o.get('wx')}[e]}
        if live and 'rep' not in f:
            e, a = max(live.items(), key=lambda q: q[1])
            if tmin(t, a, now, c) >= REPEAT:
                why = {'tp': 'It reached your price', 'sl': 'It fell to your stop price', 'end': 'The time is up', 'wolf': 'WOLF sent a SELL for it'}[e]
                out.append(([key(o, 'rep', now)], _msg(o, f'🔔 Reminder: sell {t}', f'{why}, and it is still in your list.{DONE}', e)))
    return out

def _mine(s, m): return [o for o in s.get('own') or [] if (parse(o) or ('',))[0] == 'S' and o['t'] == m.get('sym')]
def _held(s, m, pid): return isinstance(s.get('pos'), list) and pid in s['pos']
def hold(s, m, pid=None, now=None):
    """True = this phone already heard it from its sell reminder: WOLF's SELL for a trade it holds, or near stop / near target."""
    now = now or dt.datetime.now(UTC); near = str(m.get('title') or '').startswith(('🎯 Near target', '⚠️ Near stop'))
    if not (near or m.get('kind') == 'sell') or not _held(s, m, pid or m.get('pid')): return False
    return any(e in f and (near or (now - f[e]).total_seconds() < SAME) for o in _mine(s, m) for f in [fired_at(s, o)] for e in NOW_EV)
def mark(s, m, now=None):
    """Keys to store after WOLF's SELL went to a phone that holds the trade."""
    now = now or dt.datetime.now(UTC)
    if m.get('kind') != 'sell' or not _held(s, m, m.get('pid')): return []
    return [key(o, 'wolf', now) for o in _mine(s, m) if 'wolf' not in fired_at(s, o)]
def store(url, key_, sid, keys, opener=None):
    import json, urllib.request
    if not keys: return
    try: (opener or urllib.request.urlopen)(urllib.request.Request(url.rstrip('/') + '/fired', data=json.dumps({'id': sid, 'keys': keys}).encode(), method='POST', headers={'X-Key': key_, 'User-Agent': 'wolf-engine', 'Content-Type': 'application/json'}), timeout=20)
    except Exception as e: print('reminder memory fail', type(e).__name__)
