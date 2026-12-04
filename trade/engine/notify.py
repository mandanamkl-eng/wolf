# -*- coding: utf-8 -*-
"""Send each NEW buy/sell signal (4h / 1d, stocks) once to the phone via ntfy.sh.  Usage: python notify.py elc.json sent.json"""
import json, os, sys, urllib.request
topic = os.environ.get('NTFY_TOPIC', '').strip()
d = json.load(open(sys.argv[1])); sp = sys.argv[2]
try: sent = json.load(open(sp))
except Exception: sent = []
new = []
for t, it in d.get('items', {}).items():
    for tf, s in (it.get('sig') or {}).items():
        if s.get('state') in ('buy', 'sell') and s.get('last'):
            k = f"{t}|{tf}|{s['last']['ev']}|{s['last']['at']}"
            if k not in sent: new.append((k, t, tf, s))
for k, t, tf, s in new:
    if s['state'] == 'buy':
        title = f"🔺 BUY {t} ({tf})"
        msg = f"Yellow line turned UP from {s['last'].get('z')}σ. Buy ~{s['px']} · stop {s.get('stop') or round(s['px'] * (0.92 if tf == '4h' else 0.88), 2)} ({'−8%' if tf == '4h' else '−12%'}). Sell when the {tf} line turns down above +1σ (you'll get a SELL)."
        tags = 'chart_with_upwards_trend'
    else:
        title = f"🔻 SELL {t} ({tf})"
        why = {'sell': 'yellow line turned DOWN above +1σ', 'stop': 'stop hit', 'time': 'time limit'}.get(s['last'].get('why'), '')
        msg = f"{why}. Sell ~{s['last']['px']} · result {s['last'].get('r')}%."
        tags = 'chart_with_downwards_trend'
    if topic:
        try:
            import urllib.parse as up
            q = up.urlencode(dict(title=title, tags=tags, priority='4', click=f'https://mandanamkl-eng.github.io/wolf/trade/#{t}'))
            rq = urllib.request.Request(f'https://ntfy.sh/{topic}?{q}', data=msg.encode('utf-8'), method='POST')
            urllib.request.urlopen(rq, timeout=15)
        except Exception as e: print('ntfy fail', t, e)
    sent.append(k); print('sent', k)
json.dump(sent[-3000:], open(sp, 'w'))
print(len(new), 'new signals')
