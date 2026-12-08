# -*- coding: utf-8 -*-
"""Shared Web Push sender (same routing as notify.py: BUY to every phone, SELL only to phones that marked the trade)."""
import json, os, urllib.request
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
        pos = s.get('pos')   # list of trades this phone marked "I bought" (None = older app: gets every SELL as before)
        for m in msgs:
            if s.get('fav') and m.get('sym') not in s['fav'] and os.environ.get('PUSH_FAV_ONLY') == '1': continue
            if m.get('kind') == 'sell' and isinstance(pos, list) and m.get('pid') not in pos: continue   # SELL only to phones that bought this trade
            mm = dict(m)
            if m.get('kind') == 'sell' and isinstance(pos, list): mm['title'] = m['title'].replace('SELL', 'SELL your', 1)
            try: webpush(subscription_info=s['sub'], data=json.dumps(mm), vapid_private_key=priv, vapid_claims={'sub': 'mailto:noreply@wolf-trade.app'}, ttl=3600)
            except Exception as e:
                if getattr(getattr(e, 'response', None), 'status_code', 0) in (404, 410): gone.append(s['id']); break
                print('push fail', e)
    print('push sent to', len(subs), 'phones,', len(msgs), 'messages')
    if gone:
        try: urllib.request.urlopen(urllib.request.Request(url.rstrip('/') + '/gone', data=json.dumps({'ids': gone}).encode(), method='POST', headers={'X-Key': key, 'Content-Type': 'application/json'}), timeout=20)
        except Exception: pass
