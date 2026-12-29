# -*- coding: utf-8 -*-
"""Personal alerts for each phone's OWN trades (added in the app under My trades -> Add my trade).
Each phone keeps its own list (symbol, buy price, target %, stop %, WOLF exit on/off) on the push server; nobody else sees it.
Runs every few minutes from live.py. Each alert is sent once per trade. Usage: python owncheck.py <data dir>"""
import json, os, sys, urllib.request
DD = sys.argv[1]
url, key, priv = os.environ.get('PUSH_URL', '').strip().rstrip('/'), os.environ.get('PUSH_KEY', '').strip(), os.environ.get('VAPID_PRIV', '').strip()
if not (url and key and priv): sys.exit(0)
H = {'X-Key': key, 'User-Agent': 'wolf-engine'}
try: subs = json.load(urllib.request.urlopen(urllib.request.Request(url + '/subs', headers=H), timeout=20)).get('subs', [])
except Exception as e: print('own: subs fail', e); sys.exit(0)
subs = [s for s in subs if s.get('own')]
# phone lock (security review 3, 19 Dec 2026; same rule as pushlib.webpush_all): only phones that registered with their WOLF access key
# and still have access. When the server gives no list (not even one of the last 24 hours), only selling and stop messages go out. Old registrations without a phone id are skipped unless PUSH_ALLOW_LEGACY=1 (changeover days only).
_ids, _known = None, False
try:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from pushlib import access; _ids, _known = access()
except Exception: pass
subs = [s for s in subs if (s.get('dev') and (_ids is None or s['dev'] in _ids)) or (not s.get('dev') and os.environ.get('PUSH_ALLOW_LEGACY') == '1')]
if not subs: sys.exit(0)
# prices: stocks from px.json (pre / regular / after hours), coins live from Binance (24/7)
px = {}; pxat = {}
import time, datetime as _dt
def _ts(a):
    try: return _dt.datetime.fromisoformat(str(a).replace('Z', '+00:00')).timestamp()
    except Exception: return 0
try:
    _P = json.load(open(os.path.join(DD, 'px.json'))); px.update(_P.get('px', {})); _a = _ts(_P.get('at'))
    for k in _P.get('px', {}): pxat[k] = _a
except Exception: pass
try:   # stocks found by the Gap Radar (may be outside the app list)
    for k, v in json.load(open(os.path.join(DD, 'radar.json'))).get('px', {}).items(): px.setdefault(k, v)
except Exception: pass
# 28 Dec 2026: AT&T (T), Seagate (STX) and Citigroup (C) share their letters with coins on Binance and got the COIN's price here.
# A name is a coin only when WOLF's own list says so, or when WOLF has no stock price for it.
try: _L = {x.strip() for x in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'symbols.txt'))}
except Exception: _L = set()
_stk = set(px); bp = {}
def coin(t):
    if not _L: return t + 'USDT' in bp   # the list could not be read
    return t + '-USD' in _L or (t not in _stk and t not in _L and '.' not in t and t + 'USDT' in bp)
try:
    bp = {r['symbol']: float(r['price']) for r in json.load(urllib.request.urlopen('https://data-api.binance.vision/api/v3/ticker/price', timeout=20))}
    for s in subs:
        for o in s['own']:
            if coin(o['t']) and o['t'] + 'USDT' in bp: px[o['t']] = bp[o['t'] + 'USDT']; pxat[o['t']] = time.time()
except Exception as e: print('own: binance fail', e)
_ex = {}
def wolf_exit(t):
    """WOLF's tested 4h SELL rule: the 4h line turns DOWN while above +1.5 sigma. Returns the bar id when it just happened."""
    if t in _ex: return _ex[t]
    r = None
    try:
        x = json.load(open(os.path.join(DD, 'c', t + '.json')))['4h']; v, sh, tm = x['vh'], x['sh'], x['tm']
        for j in (-1, -2):   # the last two bars: the data refresh can be up to ~3h apart, so a 4h turn is never missed
            if len(v) > 4 and sh[j - 1] and v[j] < v[j - 1] and v[j - 1] >= v[j - 2] and v[j - 1] / sh[j - 1] >= 1.5: r = str(tm[j]); break
    except Exception: pass
    _ex[t] = r; return r
from pywebpush import webpush
N = lambda a: f'{a:,.2f}' if a >= 1 else f'{a:.4g}'
# ---- sell reminders of the app (28 Dec 2026, see remind.py): they work on fresh prices only, and the time messages work without a price
try: import remind
except Exception as e: remind = None; print('reminders off', type(e).__name__)
_now = _dt.datetime.now(_dt.timezone.utc); _rem = {p[1] for s in subs for p in [remind.parse(o) for o in s['own']] if p and p[0] == 'S'} if remind else set()
def fresh(t): return px.get(t) if pxat.get(t, 0) > _now.timestamp() - 1800 else None
_miss = sorted(t for t in _rem if not coin(t) and not fresh(t) and remind.is_open(t, _now))[:25]   # e.g. European funds, which are not in px.json
if _miss:
    try:
        import yfinance as yf
        _d = yf.download(_miss, period='1d', interval='5m', auto_adjust=False, group_by='ticker', threads=True, progress=False, timeout=15)
        for t in _miss:
            try:
                _c = _d[t]['Close'].dropna(); _a = _c.index[-1].timestamp() + 300
                if _a > _now.timestamp() - 2700: px[t] = float(_c.iloc[-1]); pxat[t] = _now.timestamp()   # Yahoo shows London about 15 to 20 minutes late
            except Exception: pass
    except Exception as e: print('own: price fail', type(e).__name__)
# the morning message: the last price of the last session, and the file with today's Buy signals
_mor = [s for s in subs if remind.wants(s)] if remind and _known and remind.morning(_now) else []; _feed = None; _lastpx = {}
if _mor:
    try: _feed = json.load(open(os.path.join(DD, 'dips.json')))
    except Exception: print('morning: no signal file')
    _old = lambda t: t not in px or pxat.get(t, 0) < (_now.timestamp() - 1800 if coin(t) else remind.last_close(t, _now).timestamp() - 1800)
    _need = {p[1] for s in _mor for p in [remind.parse(o) for o in s['own']] if p and p[0] == 'S'}; _lastpx = {t: px[t] for t in _need if not _old(t)}
    _get = sorted(t for t in _need if t not in _lastpx and not coin(t))[:25]
    if _get:
        try:
            import yfinance as yf
            _d = yf.download(_get, period='5d', interval='15m', auto_adjust=False, group_by='ticker', threads=True, progress=False, timeout=15)
            for t in _get:
                try:
                    _c = _d[t]['Close'].dropna()
                    if _c.index[-1].timestamp() + 900 >= remind.last_close(t, _now).timestamp() - 1800: _lastpx[t] = float(_c.iloc[-1])
                except Exception: pass
        except Exception as e: print('morning: price fail', type(e).__name__)
def good_morning(s):
    """The one message of the morning, after the reminders of the same round. A failed push is tried again in the next round."""
    r = remind.daily(s, _now, _lastpx.get, _feed, coin)
    if not r: return []
    if r[1]:
        try: webpush(subscription_info=s['sub'], data=json.dumps(r[1]), vapid_private_key=priv, vapid_claims={'sub': 'mailto:noreply@wolf-trade.app'}, ttl=7200)
        except Exception as e: print('morning push fail', type(e).__name__, getattr(getattr(e, 'response', None), 'status_code', '')); return []
    return [r[0]]
def reminders(s):
    """Send this phone's reminders; returns the keys to remember. A message that could not be handed over is not remembered, so it is tried again."""
    done = []
    for keys, m in remind.due(s, _now, fresh, coin):
        if m and not _known and not m['title'].startswith('🔔'): continue   # 'Did you buy it?' waits until the server answers
        try:
            if m:
                webpush(subscription_info=s['sub'], data=json.dumps(m), vapid_private_key=priv, vapid_claims={'sub': 'mailto:noreply@wolf-trade.app'}, ttl=3600)
                print('reminder', m['sym'], keys[0].split('|')[3])
            done += keys
        except Exception as e: print('reminder push fail', type(e).__name__, getattr(getattr(e, 'response', None), 'status_code', ''))
    return done
for s in subs:
    fired = set(s.get('fired') or []); new = []
    try: new += reminders(s) if remind else []
    except Exception as e: print('reminder error', type(e).__name__, e)
    try: new += good_morning(dict(s, fired=[*fired, *new])) if remind and _known else []
    except Exception as e: print('morning error', type(e).__name__, e)
    for o in s['own']:
        if str(o.get('id', ''))[:2] in ('S|', 'Q|', 'M|'): continue
        t, b = o['t'], o.get('px'); p = px.get(t)
        if not b or not p: continue
        r = (p / b - 1) * 100; ev = []
        if str(o.get('id', '')).startswith('L|'):   # a price line drawn on the WOLF chart (owner, 15 Dec 2026): base price + % to the line
            # fix 16 Dec 2026 (MU line 786.83 fired at ~790): the alert fired on a 5-minute price snapshot taken BEFORE the line was set.
            # Now: (1) only prices newer than the line count, (2) it fires only on a real CROSS: the price must first be seen on the
            # other side of the line, then reach it, (3) no rounding tolerance.
            up = bool(o.get('tp')); lv = b * (1 + o['tp'] / 100) if up else b * (1 - (o.get('sl') or 0) / 100)
            try: made = int(str(o['id']).split('|')[2], 36) / 1000
            except Exception: made = 0
            if pxat.get(t, 0) > made:
                arm = o['id'] + '|arm'
                if (up and p < lv) or (not up and p > lv):
                    if arm not in fired: new.append(arm); fired.add(arm)
                elif arm in fired and ((up and p >= lv) or (not up and o.get('sl') and p <= lv)):
                    when = _dt.datetime.fromtimestamp(pxat[t], _dt.timezone.utc).astimezone(__import__('zoneinfo').ZoneInfo('Europe/Oslo')).strftime('%H:%M Oslo time')
                    ev.append(('hit', f"🔔 {t} reached your price line {N(lv)}", f"{t} {'rose' if up else 'fell'} to {N(p)} at {when} (your line {N(lv)}). Prices can move again within minutes. Open WOLF to see the chart."))
            o = dict(o, tp=None, sl=None, wx=False)
        if o.get('tp') and r >= o['tp']: ev.append(('tp', f'🎯 {t} reached your target +{o["tp"]:g}%', f'Bought {N(b)}, now {N(p)} ({r:+.1f}%). Time to take profit?'))
        if o.get('sl') and r <= -o['sl']: ev.append(('sl', f'🛑 {t} hit your stop −{o["sl"]:g}%', f'Bought {N(b)}, now {N(p)} ({r:+.1f}%).'))
        if o.get('wx'):
            w = wolf_exit(t)
            if w: ev.append(('wx' + w, f'🔴 WOLF exit · {t}', f'The 4-hour line turned down from a high level. That is WOLF\'s sell sign. Bought {N(b)}, now {N(p)} ({r:+.1f}%).'))
        for k, title, body in ev:
            kk = o['id'] + '|' + k
            if kk in fired: continue
            if not _known and k == 'hit': continue   # a price line is no sale of an own trade
            try:
                webpush(subscription_info=s['sub'], data=json.dumps(dict(title=title, body=body + '\nNot financial advice. Every trade has risk; figures are estimates.', url=f'https://mandanamkl-eng.github.io/wolf/trade/#{t}', sym=t)), vapid_private_key=priv, vapid_claims={'sub': 'mailto:noreply@wolf-trade.app'}, ttl=3600)
                new.append(kk); print('own alert', t, k)
            except Exception as e: print('own push fail', e)
    if new:
        try: urllib.request.urlopen(urllib.request.Request(url + '/fired', data=json.dumps({'id': s['id'], 'keys': new}).encode(), method='POST', headers=dict(H, **{'Content-Type': 'application/json'})), timeout=20)
        except Exception as e: print('own: fired fail', e)
