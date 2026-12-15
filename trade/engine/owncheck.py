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
if not subs: sys.exit(0)
# prices: stocks from px.json (pre / regular / after hours), coins live from Binance (24/7)
px = {}
try: px.update(json.load(open(os.path.join(DD, 'px.json'))).get('px', {}))
except Exception: pass
try:   # stocks found by the Gap Radar (may be outside the app list)
    for k, v in json.load(open(os.path.join(DD, 'radar.json'))).get('px', {}).items(): px.setdefault(k, v)
except Exception: pass
try:
    bp = {r['symbol']: float(r['price']) for r in json.load(urllib.request.urlopen('https://data-api.binance.vision/api/v3/ticker/price', timeout=20))}
    for s in subs:
        for o in s['own']:
            if o['t'] + 'USDT' in bp: px[o['t']] = bp[o['t'] + 'USDT']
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
        t, b = o['t'], o.get('px'); p = px.get(t)
        if not b or not p: continue
        r = (p / b - 1) * 100; ev = []
        if str(o.get('id', '')).startswith('L|'):   # a price line drawn on the WOLF chart (owner, 15 Dec 2026): base price + % to the line
            up = bool(o.get('tp')); lv = b * (1 + o['tp'] / 100) if up else b * (1 - (o.get('sl') or 0) / 100)
            if (up and p >= lv * 0.99995) or (not up and o.get('sl') and p <= lv * 1.00005):
                ev.append(('hit', f"🔔 {t} reached your price line {N(lv)}", f"{t} {'rose' if up else 'fell'} to {N(p)} (your line {N(lv)}). Open WOLF to see the chart."))
            o = dict(o, tp=None, sl=None, wx=False)
        if o.get('tp') and r >= o['tp']: ev.append(('tp', f'🎯 {t} reached your target +{o["tp"]:g}%', f'Bought {N(b)}, now {N(p)} ({r:+.1f}%). Time to take profit?'))
        if o.get('sl') and r <= -o['sl']: ev.append(('sl', f'🛑 {t} hit your stop −{o["sl"]:g}%', f'Bought {N(b)}, now {N(p)} ({r:+.1f}%).'))
        if o.get('wx'):
            w = wolf_exit(t)
            if w: ev.append(('wx' + w, f'🔴 WOLF exit · {t}', f'The 4h line turned down from high — WOLF\'s sell rule. Bought {N(b)}, now {N(p)} ({r:+.1f}%).'))
        for k, title, body in ev:
            kk = o['id'] + '|' + k
            if kk in fired: continue
            try:
                webpush(subscription_info=s['sub'], data=json.dumps(dict(title=title, body=body + '\nNot financial advice. Every trade has risk; figures are estimates.', url=f'https://mandanamkl-eng.github.io/wolf/trade/#{t}', sym=t)), vapid_private_key=priv, vapid_claims={'sub': 'mailto:noreply@wolf-trade.app'}, ttl=3600)
                new.append(kk); print('own alert', t, k)
            except Exception as e: print('own push fail', e)
    if new:
        try: urllib.request.urlopen(urllib.request.Request(url + '/fired', data=json.dumps({'id': s['id'], 'keys': new}).encode(), method='POST', headers=dict(H, **{'Content-Type': 'application/json'})), timeout=20)
        except Exception as e: print('own: fired fail', e)
