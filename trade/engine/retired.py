# -*- coding: utf-8 -*-
"""Tickers that no longer trade or now belong to another company (30 Dec 2026). The list is retired.json.
blocked(t)     True = the engine makes no new signal and sends no message for this ticker
hush(t, sig)   the ticker's stored signals without a call: every state becomes 'wait'; past trades and their counts stay
note(S)        writes the block, its date and its reason once into the message record (sent-alerts.json)
check(...)     the daily look for the next such ticker, called by the company job (info.py) with what that job has read anyway
By hand, it prints the tickers:  python retired.py symbols.txt   (public data only; nothing is written or sent)"""
import json, os, re, sys, time
R = os.path.dirname(os.path.abspath(__file__))
try: LIST = {k: v for k, v in json.load(open(os.path.join(R, 'retired.json'))).items() if isinstance(v, dict)}
except Exception as e: LIST = {}; print('retired list', type(e).__name__)
key = lambda t: str(t).replace('^', '').replace('-USD', '')
def blocked(t): return bool((LIST.get(str(t)) or {}).get('block'))
def hush(t, sig):
    if blocked(t):
        for s in (sig or {}).values():
            if isinstance(s, dict): s['state'] = 'wait'; s['near'] = False
    return sig
def note(S, now=None):
    N = S.setdefault('notes', []); have = {(x.get('sym'), x.get('kind')) for x in N}; n = 0
    for t, v in LIST.items():
        if v.get('block') and (t, 'blocked') not in have:
            N.append(dict(kind='blocked', sym=t, at=now or time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), why=v['block']['why'])); n += 1   # at = the moment the block began to work, not the day it was written
    return n

DAYS = 4   # New York trading days without a candle
SKIP = {'inc', 'corp', 'corporation', 'co', 'company', 'companies', 'the', 'ltd', 'plc', 'limited', 'holdings', 'holding', 'group', 'sa', 'nv', 'ag', 'se', 'class', 'a', 'b', 'c', 'common', 'stock', 'de', 'trust', 'new', 'international', 'technologies', 'and', 'of'}
def words(n): return [w for w in re.sub(r'[^a-z0-9 ]', ' ', re.sub(r"[.'\u2019]", '', str(n or '').lower())).split() if w not in SKIP]
def same(a, b):
    """Same company? One shared word, or the same start, is enough; an empty name says nothing."""
    a, b = words(a), words(b)
    return not a or not b or bool(set(a) & set(b)) or a[0][:4] == b[0][:4] or ''.join(a)[:6] == ''.join(b)[:6]
def late(last, days):
    """last = day of the newest candle; days = the market's own finished days (SPY), so a feed that stops for everybody is no fault of one name."""
    return bool(last) and sum(d > last for d in days) >= DAYS
LEFT = ('15-12G', '15-12B', '25-NSE', '25')   # forms with which a share leaves the market
def left(forms, last, market):
    """A 25 or 15 form alone is no proof (companies also file it for one bond): only together with a missing candle on the market's last day."""
    return any(f in LEFT for f in forms) and bool(last) and last < market
def check(names, seen):
    """names {t: the company we put on the list}; seen {t: {'name', 'last' day, 'forms' of the last 60 days}} incl. SPY and its 'days'. -> {t: why}; names already on the list are left out."""
    days = (seen.get('SPY') or {}).get('days') or []; out = {}
    if not days: return None   # without the market's own days nothing can be said
    for t, x in seen.items():
        if t in LIST or t == 'SPY' or not x: continue
        if late(x.get('last'), days): out[t] = 'no price for %d trading days' % sum(d > x['last'] for d in days)
        elif left(x.get('forms') or [], x.get('last'), days[-1]): out[t] = 'leaves the market (SEC form)'
        elif names.get(t) and x.get('name') and not same(names[t], x['name']): out[t] = 'another company name: ' + str(x['name'])[:40]
    return out

def names():
    try: return json.load(open(os.path.join(R, 'symbol_names.json')))
    except Exception: return {}
def chart(t):
    """name, newest daily candle and the days of the last month from Yahoo's chart (one small request a name)"""
    import urllib.request, urllib.error, urllib.parse, datetime as dt
    from zoneinfo import ZoneInfo
    u = 'https://query1.finance.yahoo.com/v8/finance/chart/' + urllib.parse.quote(t.replace('.', '-')) + '?range=1mo&interval=1d'
    for k in range(3):
        try: r = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=20))['chart']['result'][0]; break
        except urllib.error.HTTPError as e:
            if e.code == 404: return {'gone': 1}
        except Exception: pass
        time.sleep(2 + 3 * k)
    else: return None   # could not look: said as such, never as 'all well'
    f = lambda x: dt.datetime.fromtimestamp(x, ZoneInfo('America/New_York')).strftime('%Y-%m-%d'); T = [f(x) for x in r.get('timestamp') or []]; m = r['meta']
    return dict(name=m.get('longName') or m.get('shortName'), last=T[-1] if T else f(m['regularMarketTime']) if m.get('regularMarketTime') else None, days=T)
def look(syms, forms=None):
    """The whole daily check: about 330 small requests, two at a time. -> ({t: why}, number that could not be read)"""
    import concurrent.futures as cf
    L = ['SPY'] + [s for s in syms if s != 'SPY' and s not in LIST and not s.startswith('^') and not s.endswith('-USD') and '=' not in s]
    with cf.ThreadPoolExecutor(2) as ex: S = dict(zip(L, ex.map(chart, L)))
    for t, f in (forms or {}).items():
        if S.get(t): S[t]['forms'] = f
    bad = sum(x is None for x in S.values()); out = check(names(), S)
    if out is None: return {}, len(L)
    out.update({t: 'the price source does not know this ticker' for t, x in S.items() if x and x.get('gone')})
    return out, bad
def say(out, bad, n):   # the job's log is public: numbers only
    return f"ticker check: {n} names, {len(out)} to look at, {bad} could not be read" + (' (by hand: python retired.py symbols.txt)' if out or bad else '')
if __name__ == '__main__':
    S = [x.strip() for x in open(sys.argv[1]) if x.strip() and not x.startswith('#')]; out, bad = look(S)
    print(say(out, bad, len(S)))
    for t, w in sorted(out.items()): print(' ', t, '|', names().get(t), '|', w)
