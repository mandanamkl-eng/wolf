# -*- coding: utf-8 -*-
"""Record of every message WOLF sends (owner, 28 Dec 2026: "save the notifications, so that you can see the answer: did it make money or lose?").
Same format as the record of the live signal job (data/sent-live.json); this file is data/sent-alerts.json, written by the live watcher only.
  {"v": 1, "at", "items": [...], "summary": [...], "notes": [{"kind": "blocked", "sym", "at" (from when), "why"}]}
  item: id, at (UTC), src "alerts", rule, group (stock | coin), kind (buy | sell | look), way (1 = should rise, -1 = should fall, 0 = says neither), sym, title,
        price (at the message), cost_pct, trade (trade id or null), to ("all" | "watchlist" = rings only where the name is on the watchlist),
        start  [price, market price, seconds after the message]   first price of the open market at least a minute later: a person needs that long
        after  {"15m" | "1h" | "4h" | "1d" | "5d": [change %, market change %, minutes late]}   from start, before costs; a closed market = its next open
        result {"at", "price", "pct", "market_pct"}   buy only, when WOLF sent the SELL of the same trade
Market = SPY for stocks, BTC for coins. Nothing about people: sell reminders, own trades and own price lines are not in here.
Three-week test (owner, 29 Dec 2026), only for messages in TEST; the rules were written before counting: wolf-info/notification-test/DEFINITION.md.
        stop, target, last  the prices and the last day the message named (null = it named none);  phones  how many phones took it (absent = not known)
        verdict {"v": "hit" | "miss", "by": "stop" | "target" | "sold" | "last" | "1d", "at", "pct" (after costs; a fall: plain change), "market_pct"}   absent = still open or not judged
All prices are read afterwards from 5-minute candles (Yahoo, Binance), so a restart of the job loses nothing. Items are never deleted or reworded.
Usage: python msglog.py <data dir>"""
import sys, os, json, re, time, bisect, datetime as dt, urllib.parse
from zoneinfo import ZoneInfo
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wolfdata as W
UTC = dt.timezone.utc; NYC = ZoneInfo('America/New_York'); FILE = 'sent-alerts.json'
AFTER = {'15m': 900, '1h': 3600, '4h': 4 * 3600, '1d': 86400, '5d': 5 * 86400}
DELAY, BAR, ENOUGH_N, ENOUGH_DAYS = 60, 300, 100, 60
COST = {'stock': 0.2, 'coin': 2.0}; MARKET = {'stock': 'SPY', 'coin': 'BTC'}
MAXDAYS = 55   # Yahoo keeps 5-minute candles for 60 days
TEST = ('2026-12-28T23:00:00Z', '2027-01-19T23:00:00Z')   # 29 Dec 2026 to 19 Jan 2027, Oslo days; the end is not in it
LOOK = 7200   # stop and target are looked up at most every two hours
OTHER = ('live', 'yellow')   # the live signal job keeps its own record; the yellow line is recorded per name by notify.py

ts = lambda s: dt.datetime.fromisoformat(str(s).replace('Z', '+00:00')).timestamp()
iso = lambda t: dt.datetime.fromtimestamp(t, UTC).strftime('%Y-%m-%dT%H:%M:%SZ')
change = lambda a, b: round(100 * (b / a - 1), 2) if a and b else None

def load(path):
    try: S = json.load(open(path))
    except FileNotFoundError: S = {}   # a file that cannot be read stops the round: never start an empty record over an old one
    S.setdefault('v', 1); S.setdefault('items', []); return S
def save(path, S):
    S['at'] = iso(time.time()); S['summary'] = summary(S['items'])
    with open(path + '.tmp', 'w') as f: json.dump(S, f, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
    os.replace(path + '.tmp', path)
def item(at, sym, kind, way, rule, title, coin, trade=None, to='all'):
    g = 'coin' if coin else 'stock'; r = dict(id=f'{at}|{sym}|{rule}|{kind}', at=at, src='alerts', rule=rule, group=g, kind=kind, way=way, sym=sym, title=title, price=None, cost_pct=COST[g], trade=trade, to=to, start=None, after={})
    if kind == 'buy': r['result'] = None
    return r
def add(S, rows):
    have = {r['id']: r for r in S['items']}; n = 0; same = {}   # the models job hands its messages in twice, minutes apart
    for r in S['items']: same.setdefault((r['sym'], r['rule'], r['kind'], r['title']), []).append(ts(r['at']))
    for r in rows:
        o = have.get(r['id'])
        q = same.setdefault((r['sym'], r['rule'], r['kind'], r['title']), [])
        if o is None and any(abs(t - ts(r['at'])) < 2700 for t in q): continue
        if o is None: q.append(ts(r['at'])); S['items'].append(r); have[r['id']] = r; n += 1; continue
        for k in ('stop', 'target', 'last', 'phones'):   # known later than the message itself, or saved before these fields existed
            if r.get(k) is not None and o.get(k) is None: o[k] = r[k]; n += 1
    return n

def trade_id(x):
    """The trade a message belongs to: its pid, or the id in its link."""
    if x.get('pid'): return x['pid']
    m = re.search(r'[?&](?:buy|sell|mt)=([^&#]+)', str(x.get('url') or '')); v = urllib.parse.unquote(m.group(1)) if m else None
    return v if v and '|' in v else None
def named(body, at):
    """Stop price, target price and last day that a trade message names; only what its own fixed sentences say."""
    b = str(body or ''); num = lambda m: float(m.group(1).replace(',', '').rstrip('.')) if m else None; N = r'[~$]*(\d[\d,]*\.?\d*)'
    st = num(re.search(r'Stop-loss: ' + N, b) or re.search(r'· stop ' + N, b)); tg = num(re.search(r'When to sell: (?:at|around) ' + N, b) or re.search(r'· target ' + N, b)); last = None
    m = re.search(r'closes it on \w{3} (\d{1,2}) (\w{3})', b)
    if m:
        a = dt.date.fromisoformat(at[:10])
        for y in (a.year, a.year + 1):
            d = dt.datetime.strptime(f'{m.group(1)} {m.group(2)} {y}', '%d %b %Y').date()
            if d >= a: last = d.isoformat(); break
    return dict(stop=st or None, target=tg or None, last=last)
def from_inbox(x, coin=lambda t: False):
    """Rows for one message of the shared list (alerts.json); [] when it is about no name (game plan, weekly review) or is recorded elsewhere."""
    if x.get('src') in OTHER or not x.get('at'): return []
    t = trade_id(x); s = x.get('sym'); title = str(x.get('title') or ''); kind = x['kind'] if x.get('kind') in ('buy', 'sell') else 'look'
    if x.get('ev'): return [item(x['at'], e[0], kind, e[1], e[2], title, coin(e[0]), t) for e in x['ev']]
    if not s: return []
    p = t.split('|') if t else []; rule = (p[1] if p[0] == s else p[0]) if len(p) > 1 else 'jump' if 'radar=' in str(x.get('url')) else 'other'
    if kind == 'look' and rule != 'jump': way = 0
    else: way = {'buy': 1, 'sell': -1}.get(kind) or (-1 if re.search(r'[-−]\d[\d.]*%', title) else 1)
    r = item(x['at'], s, kind, way, rule, title, coin(s), t)
    if kind == 'buy': r.update(named(x.get('body'), x['at']))
    if x.get('phones') is not None: r['phones'] = x['phones']
    return [r]

# ---- when can a person trade?
def regular(day):
    """Opening and closing time (seconds) of New York on a calendar day, or None."""
    d = day.isoformat()
    if day.weekday() >= 5 or d in W.NY_HOLIDAYS: return None
    return tuple(dt.datetime(day.year, day.month, day.day, *x, tzinfo=NYC).timestamp() for x in ((9, 30), (13, 0) if d in W.NY_EARLY else (16, 0)))
def live_at(t, group):
    """The first moment from t on at which a candle of the open market starts."""
    t = -(-t // BAR) * BAR
    if group == 'coin': return t
    day = dt.datetime.fromtimestamp(t, NYC).date()
    for i in range(12):
        s = regular(day + dt.timedelta(days=i))
        if s and t < s[1]: return max(t, s[0])
    return t
def due(r, now):
    """Moments of this row that lie at least one finished candle back and are not filled in yet: {name: moment}."""
    a = ts(r['at']); out = {}
    if r['start'] is None: out['start'] = a + DELAY; base = live_at(a + DELAY, r['group'])
    else: base = a + r['start'][2]
    for h, sec in AFTER.items():
        if h not in r['after']: out[h] = base + sec
    return {k: t for k, t in out.items() if live_at(t, r['group']) + BAR + 60 <= now}

def fill(S, now, src):
    """src.load({(group, sym): from}) then src.first(group, sym, t) -> (price, time) at or after t in the open market, src.last(...) -> price just before t. Returns the number of changes."""
    fresh = lambda r: now - ts(r['at']) < MAXDAYS * 86400
    todo = [(r, due(r, now)) for r in S['items'] if len(r['after']) < len(AFTER) and fresh(r)]; todo = [(r, d) for r, d in todo if d]
    sells = {}
    for r in S['items']:
        if r['kind'] == 'sell' and r['trade']: sells.setdefault(r['trade'], []).append(r)
    ends = [(b, next((s for s in sells.get(b['trade'], []) if s['at'] >= b['at']), None)) for b in S['items'] if b['kind'] == 'buy' and b['trade'] and not b['result']]
    ends = [(b, s) for b, s in ends if s and now - ts(s['at']) > BAR + 60 and fresh(s)]
    need = {}
    for r in [r for r, _ in todo] + [b for b, _ in ends]:
        for k in ((r['group'], r['sym']), (r['group'], MARKET[r['group']])): need[k] = min(need.get(k, 9e18), max(ts(r['at']), now - MAXDAYS * 86400))
    if not need: return 0
    src.load(need); n = 0
    for r, d in todo:
        g, s, m, a = r['group'], r['sym'], MARKET[r['group']], ts(r['at'])
        if r['price'] is None: r['price'] = src.last(g, s, a)
        if r['start'] is None:
            x = src.first(g, s, a + DELAY)
            if not x: continue
            k = src.first(g, m, x[1]); r['start'] = [x[0], k and k[0], round(x[1] - a)]; n += 1
        t0 = a + r['start'][2]; p0, k0 = src.first(g, s, t0), src.first(g, m, t0)   # read again together with the later price: a split between them cannot look like a loss
        for h in AFTER:
            t = t0 + AFTER[h]
            if h in r['after'] or h not in d or live_at(t, g) + BAR + 60 > now: continue
            x = src.first(g, s, t)
            if not x or not p0: continue
            k = src.first(g, m, x[1]); r['after'][h] = [change(p0[0], x[0]), change(k0[0], k[0]) if k0 and k else None, round((x[1] - t) / 60)]; n += 1
    for b, e in ends:
        g, s, m, a, z = b['group'], b['sym'], MARKET[b['group']], ts(b['at']), ts(e['at']); p1 = src.last(g, s, z); old = now - a >= MAXDAYS * 86400
        p0 = b['price'] if old else src.last(g, s, a)
        if not p0 or not p1: continue
        b['result'] = dict(at=e['at'], price=p1, pct=change(p0, p1), market_pct=None if old else change(src.last(g, m, a), src.last(g, m, z))); n += 1
    return n

def judge(S, now, src):
    """Hit or missed, once and for good, for the messages of the three-week test. Returns the number of changes."""
    n = 0; T = [r for r in S['items'] if TEST[0] <= r['at'] < TEST[1] and r['start'] and not r.get('verdict')]; walk = []
    for r in T:
        if r['kind'] == 'buy':
            t0 = ts(r['at']) + r['start'][2]
            if now - r.get('seen', 0) >= LOOK and live_at(max(t0, r.get('seen', 0)), r['group']) + BAR + 60 <= now: walk.append((r, t0))
        elif r['kind'] == 'look' and r['way'] and '1d' in r['after']:
            c, m, _ = r['after']['1d']; r['verdict'] = dict(v='hit' if c * r['way'] > 0 else 'miss', by='1d', at=iso(ts(r['at']) + r['start'][2] + 86400), pct=round(c - (r['cost_pct'] if r['way'] > 0 else 0), 2), market_pct=m); n += 1
    if not walk: return n
    need = {}
    for r, t0 in walk:
        for k in ((r['group'], r['sym']), (r['group'], MARKET[r['group']])): need[k] = min(need.get(k, 9e18), t0)
    src.load(need)
    for r, t0 in walk:
        g, s, m = r['group'], r['sym'], MARKET[r['group']]; x = src.first(g, s, t0)
        if not x or not src.last(g, s, now): continue   # no prices this time: look again
        p0, k0 = x[0], src.first(g, m, t0); f = p0 / r['start'][0]; f = 1 if abs(f - 1) < .15 else f   # a split since then: the named prices move with it
        stop, target = (r.get(k) and r[k] * f for k in ('stop', 'target'))
        sell = min((ts(q['at']) for q in S['items'] if q['kind'] == 'sell' and q['trade'] and q['trade'] == r['trade'] and q['at'] >= r['at']), default=None)
        sold = src.first(g, s, sell + DELAY) if sell is not None else None; end = None
        if r.get('last'): d = dt.date.fromisoformat(r['last']); end = (regular(d) or (0, 0))[1] if g == 'stock' else dt.datetime(d.year, d.month, d.day, tzinfo=UTC).timestamp() + 86400
        if end and end <= t0: end = None
        out = None
        for t, o, c, h, l in src.path(g, s, t0, now - BAR - 60):
            if sold and t >= sold[1]: out = ('sold', sold[0], sold[1]); break
            if end and t >= end: break
            if stop and l <= stop: out = ('stop', min(stop, o), t); break
            if target and h >= target: out = ('target', max(target, o), t); break
        if not out and end and now >= end + BAR + 60: out = ('last', src.last(g, s, end), end)
        r['seen'] = round(now); n += 1
        if not out or not out[1]: continue
        by, p, t = out; e = src.last(g, m, t) if by == 'last' else (src.first(g, m, t) or [None])[0]; pct = round(100 * (p / p0 - 1) - r['cost_pct'], 2)
        r['verdict'] = dict(v='hit' if pct > 0 else 'miss', by=by, at=iso(t), pct=pct, market_pct=change(k0[0], e) if k0 and e else None); r.pop('seen')
    return n

def summary(items):
    """Per rule and direction. right = share of messages whose direction came true (a buy or a rise: after costs), avg_pct = average change (a rise: after costs, as if bought a minute later)."""
    out = []; G = {}
    for r in items:
        if r['way']: G.setdefault((r['rule'], r['group'], r['kind'], r['way']), []).append(r)
    for (rule, g, kind, way), R in sorted(G.items()):
        def row(after, X):
            if not X: return
            v = [x[0] - (COST[g] if way > 0 else 0) for _, x in X]; mk = [x[1] for _, x in X if x[1] is not None]; days = len({r['at'][:10] for r, _ in X})
            out.append(dict(rule=rule, group=g, kind=kind, way=way, after=after, n=len(X), days=days, right=round(100 * sum(a * way > 0 for a in v) / len(v)), avg_pct=round(sum(v) / len(v), 2),
                            market_avg_pct=round(sum(mk) / len(mk), 2) if mk else None, enough=len(X) >= ENOUGH_N and days >= ENOUGH_DAYS))
        for h in AFTER: row(h, [(r, r['after'][h]) for r in R if h in r['after']])
        row('sold', [(r, (r['result']['pct'], r['result']['market_pct'])) for r in R if r.get('result')])
    return out

class Candles:
    """5-minute candles: stocks from Yahoo (also before and after hours, for the price at the message), coins from Binance."""
    def __init__(self): self.S, self.R, self.C = {}, {}, {}   # all candles, those of the open market, coins
    def load(self, need):
        import yfinance as yf
        L = sorted(s for g, s in need if g == 'stock'); a = min([t for (g, _), t in need.items() if g == 'stock'] or [0])
        for i in range(0, len(L), 60):
            ch = L[i:i + 60]; d = yf.download(ch, start=dt.datetime.fromtimestamp(a - 4 * 86400, UTC).strftime('%Y-%m-%d'), interval='5m', auto_adjust=False, group_by='ticker', threads=True, progress=False, prepost=True)
            for s in ch:
                try:
                    x = d[s][['Open', 'Close', 'High', 'Low']].dropna(); self.put(s, [(int(t.timestamp()), float(o), float(c), float(h), float(l)) for t, o, c, h, l in zip(x.index, x.Open, x.Close, x.High, x.Low) if o > 0 and c > 0])
                except Exception: pass
    def put(self, s, bars): self.S[s] = bars; self.R[s] = [b for b in bars if live_at(b[0], 'stock') == b[0]]
    def _coin(self, s, **q):
        k = (s, *sorted(q.items()))
        if k not in self.C:
            import urllib.request
            try: self.C[k] = json.load(urllib.request.urlopen('https://data-api.binance.vision/api/v3/klines?' + urllib.parse.urlencode({'symbol': s + 'USDT', 'interval': '5m', 'limit': 1, **q}), timeout=15))
            except Exception: self.C[k] = []
        return self.C[k]
    def first(self, g, s, t):
        if g == 'coin':
            x = self._coin(s, startTime=int(t * 1000)); return (float(x[0][1]), x[0][0] / 1000) if x else None
        L = self.R.get(s, []); i = bisect.bisect_left(L, (t,)); return (L[i][1], L[i][0]) if i < len(L) else None
    def path(self, g, s, a, b):
        """Finished candles of the open market that start from a to b: (time, open, close, high, low)."""
        if g != 'coin':
            for x in self.R.get(s, []):
                if a <= x[0] <= b: yield x if len(x) == 5 else (*x, max(x[1:]), min(x[1:]))
            return
        while a <= b:
            L = self._coin(s, limit=1000, startTime=int(a * 1000), endTime=int(b * 1000))
            for x in L: yield x[0] / 1000, float(x[1]), float(x[4]), float(x[2]), float(x[3])
            if not L: return
            a = L[-1][0] / 1000 + BAR
    def last(self, g, s, t):
        if g == 'coin':
            x = self._coin(s, endTime=int((t - BAR) * 1000)); return float(x[0][4]) if x else None
        L = self.S.get(s, []); i = bisect.bisect_right(L, (t - BAR, 9e18)); return L[i - 1][2] if i else None

def coins(eng=os.path.dirname(os.path.abspath(__file__))):
    try: L = {x.strip() for x in open(os.path.join(eng, 'symbols.txt'))}
    except Exception: L = set()
    return lambda t: f'{t}-USD' in L
def main(DD, src=None, now=None):
    path = os.path.join(DD, FILE); S = load(path); now = now or time.time(); c = coins()
    try: A = json.load(open(os.path.join(DD, 'alerts.json'))).get('items', [])
    except Exception as e: A = []; print('message record: no alert list', type(e).__name__)
    n = add(S, [r for x in reversed(A) for r in from_inbox(x, c)]); m = 0
    src = src or Candles()
    try: m = fill(S, now, src); m += judge(S, now, src)
    except Exception as e: print('message record: prices failed', type(e).__name__, e)
    try: import retired; q = retired.note(S)   # why a name gives no more messages, with the moment it began: the count stays explainable
    except Exception as e: q = 0; print('message record: no block note', type(e).__name__)
    if n or m or q or not os.path.exists(path): save(path, S)
    I = S['items']; print(f"message record: {len(I)} saved ({n} new), {sum(1 for r in I if r['start'])} with a first price, {sum(1 for r in I if '1d' in r['after'])} with a day, {sum(1 for r in I if r.get('result'))} trades closed; test: {sum(1 for r in I if TEST[0] <= r['at'] < TEST[1])} messages, {sum(1 for r in I if r.get('verdict'))} judged", flush=True)
    return n + m
def turns(yellow, msgs, at, coin):
    """Rows for the yellow line (entries of turnalarm.yellow_turns) and the Cycle and Momentum alarm (messages with turn)."""
    ph = lambda r, x: dict(r, phones=x['phones']) if x.get('phones') is not None and r['to'] == 'all' else r   # a watchlist name would tell that somebody watches it
    L = [ph(item(at, e['sym'], 'look', 1 if e['way'] > 0 else -1, e.get('kind') or 'yellow', f"Yellow line {'up' if e['way'] > 0 else 'down'}: " + (f"1h {e['z1']:+.1f}\u03c3, " if 'z1' in e else '') + f"4h {e['z4']:+.1f}\u03c3, Daily {e['zd']:+.1f}\u03c3", coin(e['sym']), to='all' if e['grp'] else 'watchlist'), e) for e in yellow]
    return L + [ph(item(at, m['sym'], 'look', 1 if m['turn'] == 'up' else -1, 'cycle', m['title'], coin(m['sym']), to='all' if m.get('grp') else 'watchlist'), m) for m in msgs if m.get('turn') in ('up', 'down') and m.get('sym')]
def note(DD, rows):
    """Rows from another part of the same job (notify.py: turns of the charts, per name)."""
    if rows: path = os.path.join(DD, FILE); S = load(path); add(S, rows); save(path, S)
if __name__ == '__main__': main(sys.argv[1])
