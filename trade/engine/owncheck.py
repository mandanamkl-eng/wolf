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
# and still have access. Unknown registry access or legacy registrations are never sufficient for personal notifications.
_ids = None
try:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from pushlib import gate_ids; _ids = gate_ids()
except Exception: pass
if _ids is None:
    print('own: skipped: cannot verify current phone access'); sys.exit(0)
subs = [s for s in subs if s.get('dev') and s['dev'] in _ids]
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
try:
    bp = {r['symbol']: float(r['price']) for r in json.load(urllib.request.urlopen('https://data-api.binance.vision/api/v3/ticker/price', timeout=20))}
    for s in subs:
        for o in s['own']:
            if o['t'] + 'USDT' in bp: px[o['t']] = bp[o['t'] + 'USDT']; pxat[o['t']] = time.time()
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
for s in subs:
    fired = set(s.get('fired') or []); new = []
    for o in s['own']:
        t, b = o['t'], o.get('px'); p = px.get(t); ev = []
        if str(o.get('id', '')).startswith('R|'):
            # a test call asked for on this phone (Quiet, 23 Dec 2026): one real push through the same path as a price call, so the owner can
            # see that WOLF reaches the phone and how long it takes. No price is involved. Not kept longer than 10 minutes: a late test proves nothing.
            ev.append(('ring', 'WOLF test call', 'WOLF can reach this phone.', dict(kind='ring', rid=o['id'], sent=int(time.time() * 1000)), 600))
            o = dict(o, tp=None, sl=None, wx=False); b = p = 1
        if not b or not p: continue
        r = (p / b - 1) * 100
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
                    when = _dt.datetime.fromtimestamp(pxat[t], _dt.timezone.utc).strftime('%H:%M UTC')
                    ev.append(('hit', f"🔔 {t} reached your price line {N(lv)}", f"{t} {'rose' if up else 'fell'} to {N(p)} at {when} (your line {N(lv)}). Prices can move again within minutes. Open WOLF to see the chart.",
                               # Quiet, 23 Dec 2026: the phone knows which of its own prices this is (its words never leave the phone). A call for the owner's own
                               # price stays true for a day, so a phone that was off still gets it when it comes back (was 1 hour).
                               dict(kind='line', lid=o['id'], up=up, p=N(p), at=int(pxat[t] * 1000), sent=int(time.time() * 1000)), 86400))
            o = dict(o, tp=None, sl=None, wx=False)
        if o.get('tp') and r >= o['tp']: ev.append(('tp', f'🎯 {t} reached your target +{o["tp"]:g}%', f'Bought {N(b)}, now {N(p)} ({r:+.1f}%). Time to take profit?'))
        if o.get('sl') and r <= -o['sl']: ev.append(('sl', f'🛑 {t} hit your stop −{o["sl"]:g}%', f'Bought {N(b)}, now {N(p)} ({r:+.1f}%).'))
        if o.get('wx'):
            w = wolf_exit(t)
            if w: ev.append(('wx' + w, f'🔴 WOLF exit · {t}', f'The 4h line turned down from high — WOLF\'s sell rule. Bought {N(b)}, now {N(p)} ({r:+.1f}%).'))
        for k, title, body, *x in ev:
            kk = o['id'] + '|' + k; more, ttl = (x[0] if x else {}), (x[1] if len(x) > 1 else 3600)
            if kk in fired: continue
            try:
                webpush(subscription_info=s['sub'], data=json.dumps(dict(title=title, body=body + '\nNot financial advice. Every trade has risk; figures are estimates.', url=f'https://mandanamkl-eng.github.io/wolf/trade/#{t}', sym=t, **more)), vapid_private_key=priv, vapid_claims={'sub': 'mailto:noreply@wolf-trade.app'}, ttl=ttl)
                new.append(kk); print('own alert', t, k)
            except Exception as e: print('own push fail', e)
    if new:
        try: urllib.request.urlopen(urllib.request.Request(url + '/fired', data=json.dumps({'id': s['id'], 'keys': new}).encode(), method='POST', headers=dict(H, **{'Content-Type': 'application/json'})), timeout=20)
        except Exception as e: print('own: fired fail', e)
