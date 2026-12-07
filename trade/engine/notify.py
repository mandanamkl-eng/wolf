# -*- coding: utf-8 -*-
"""Send each NEW buy/sell signal (30m short + 4h swing, stocks); a SELL is sent only for a BUY that was sent once to the phone via ntfy.sh.  Usage: python notify.py elc.json sent.json"""
import json, os, sys, urllib.request
topic = os.environ.get('NTFY_TOPIC', '').strip()
ONLY = [x for x in os.environ.get('NTFY_TFS', '').split(',') if x]
d = json.load(open(sys.argv[1])); sp = sys.argv[2]
try: sent = json.load(open(sp))
except Exception: sent = []
NM = {'30m': ('⚡ short ⭐⭐⭐', 0.5, '~1 trading day'), '4h': ('📈 swing ⭐⭐⭐', 1.5, '~2 weeks'), '4hb': ('📈 swing ⭐⭐', 1.5, '~2 weeks'), '8h': ('🧪 crypto (experimental)', 2.0, '~2-3 weeks')}
EXP = {'30m': '60% win', '4h': '65% win, about +2% per trade', '4hb': '57% win, about +1.1% per trade', '8h': '54% win, about +5% per trade'}
PUSH = []
def webpush_all(msgs):
    """Direct WOLF Trade notifications (Web Push) to every phone that turned them on in the app. Needs PUSH_URL, PUSH_KEY, VAPID_PRIV."""
    url, key, priv = os.environ.get('PUSH_URL', '').strip(), os.environ.get('PUSH_KEY', '').strip(), os.environ.get('VAPID_PRIV', '').strip()
    if not (msgs and url and key and priv): return
    try:
        from pywebpush import webpush, WebPushException
        rq = urllib.request.Request(url.rstrip('/') + '/subs', headers={'X-Key': key, 'User-Agent': 'wolf-engine'})
        subs = json.load(urllib.request.urlopen(rq, timeout=20)).get('subs', [])
    except Exception as e: print('push list fail', e); return
    gone = []
    for s in subs:
        for m in msgs:
            if s.get('fav') and m.get('sym') not in s['fav'] and os.environ.get('PUSH_FAV_ONLY') == '1': continue
            try: webpush(subscription_info=s['sub'], data=json.dumps(m), vapid_private_key=priv, vapid_claims={'sub': 'mailto:noreply@wolf-trade.app'}, ttl=3600)
            except Exception as e:
                if getattr(getattr(e, 'response', None), 'status_code', 0) in (404, 410): gone.append(s['id']); break
                print('push fail', e)
    print('push sent to', len(subs), 'phones,', len(msgs), 'messages')
    if gone:
        try: urllib.request.urlopen(urllib.request.Request(url.rstrip('/') + '/gone', data=json.dumps({'ids': gone}).encode(), method='POST', headers={'X-Key': key, 'Content-Type': 'application/json'}), timeout=20)
        except Exception: pass
new = []
for t, it in d.get('items', {}).items():
    for tf, s in (it.get('sig') or {}).items():
        if tf not in NM or (ONLY and tf not in ONLY): continue   # 30mb (tier 1) is shown in the app only
        if tf == '4hb' and s.get('state') == 'buy' and ((it.get('sig') or {}).get('4h') or {}).get('state') == 'buy': continue   # the ⭐⭐⭐ alert already covers it
        if s.get('state') in ('buy', 'sell') and s.get('last'):
            k = f"{t}|{tf}|{s['last']['ev']}|{s['last']['at']}"
            if k not in sent: new.append((k, t, tf, s))
for k, t, tf, s in new:
    nm, sz, hold = NM.get(tf, (tf, 1, ''))
    if s['state'] == 'buy':
        title = f"🟢 BUY {t} · {nm} ({tf})"
        msg = (f"{t}'s yellow line turned UP from {s['last'].get('z')}σ {'' if tf == '4hb' else ' and the whole market is also oversold'}{' (BTC too, and both above their long-term average)' if tf == '8h' else ''}. "
               f"Buy ~{s['px']} · safety stop {s.get('stop')}. Usual hold {hold}. Tested: {EXP.get(tf, '')}. You will get a SELL alert when the {tf} line turns down above +{sz}σ. Leverage X1, not advice.")
        tags = 'chart_with_upwards_trend'
    else:
        if f"{t}|{tf}|buy|{s['last'].get('buy_at')}" not in sent:   # only send a SELL for a BUY we sent
            sent.append(k); continue
        title = f"🔴 SELL {t} · {nm} ({tf})"
        why = {'sell': f'yellow line turned DOWN above +{sz}σ', 'stop': 'safety stop hit', 'time': 'time limit reached'}.get(s['last'].get('why'), '')
        msg = f"{why}. Sell ~{s['last']['px']} (bought {s['last'].get('entry')}) → {s['last'].get('r')}%."
        tags = 'chart_with_downwards_trend'
    if topic:
        try:
            import urllib.parse as up
            q = up.urlencode(dict(title=title, tags=tags, priority='4', click=f'https://mandanamkl-eng.github.io/wolf/trade/#{t}'))
            rq = urllib.request.Request(f'https://ntfy.sh/{topic}?{q}', data=msg.encode('utf-8'), method='POST')
            urllib.request.urlopen(rq, timeout=15)
        except Exception as e: print('ntfy fail', t, e)
    PUSH.append(dict(title=title, body=msg, url=f'https://mandanamkl-eng.github.io/wolf/trade/#{t}', sym=t))
    sent.append(k); print('sent', k)
webpush_all(PUSH)
json.dump(sent[-3000:], open(sp, 'w'))
print(len(new), 'new signals')
