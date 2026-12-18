# -*- coding: utf-8 -*-
"""Shared Web Push sender (same routing as notify.py: BUY to every phone, SELL only to phones that marked the trade)."""
import json, os, re, urllib.request
DISC = 'Not financial advice. Every trade has risk; figures are estimates.'
def disc(b):
    """Owner policy (15 Dec 2026): every alert ends with this short disclaimer (replaces the older 'Not advice.' endings)."""
    b = (b or '').rstrip()
    if DISC in b: return b
    b = re.sub(r'\s*(Not financial advice|Not advice|Tested rules, not financial advice)\.?\s*$', '', b)
    return (b + '\n' + DISC).strip()
def log_alerts(msgs, path=None):
    """In-app alert inbox (owner, 15 Dec 2026): every alert the engine sends is also kept in data/alerts.json (newest first, last 300),
    so anyone who missed a notification can read it in the app. Public data only: title, text, symbol, kind, level, link, time.
    Writes only on the GitHub runner (or with an explicit path), so local tests never touch the real file."""
    if not msgs: return
    if path is None:
        if os.environ.get('GITHUB_ACTIONS') != 'true': return
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'alerts.json')
    import time
    try: old = json.load(open(path)).get('items', [])
    except Exception: old = []
    at = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    new = [dict(at=at, title=m.get('title', ''), body=disc(m.get('body', '')), sym=m.get('sym'), kind=m.get('kind'), lv=m.get('lv'), url=m.get('url')) for m in msgs]
    try:
        with open(path + '.tmp', 'w') as f: json.dump(dict(at=at, items=(new[::-1] + old)[:300]), f, ensure_ascii=False, separators=(',', ':'))
        os.replace(path + '.tmp', path)
    except Exception as e: print('alert log fail', e)
# owner 18 Dec 2026 17:15 Oslo: "notification faghat vase kharid va forosh biad felan" = phone pushes ONLY for BUY and SELL for now.
# Game plan, trade-time reminder, near stop/target, weekly review, radar, AI panic, news, oil shadow: inbox only (log_alerts keeps them).
# Her own price-line alerts (owncheck.py) send directly and stay on. PUSH_ALL_KINDS=1 brings every kind back.
PHONE_KINDS = ('buy', 'sell')
def phone_only(msgs):
    if os.environ.get('PUSH_ALL_KINDS') == '1': return list(msgs or [])
    return [m for m in (msgs or []) if m.get('kind') in PHONE_KINDS]
def ntfy_all(msgs):
    """Backup channel (owner, 15 Dec 2026: iPhone web push not arriving): the same alerts also go to the ntfy app topic NTFY_TOPIC.
    No per-phone filter there, so every BUY and SELL is sent. Only on the GitHub runner."""
    topic = os.environ.get('NTFY_TOPIC', '').strip()
    if not (msgs and topic) or os.environ.get('GITHUB_ACTIONS') != 'true': return
    import urllib.parse as up
    for m in msgs:
        try:
            q = up.urlencode(dict(title=m.get('title', 'WOLF Trade'), priority='5' if m.get('kind') in ('buy', 'sell') else '4', click=m.get('url') or 'https://mandanamkl-eng.github.io/wolf/trade/'))
            urllib.request.urlopen(urllib.request.Request(f'https://ntfy.sh/{topic}?{q}', data=disc(m.get('body')).encode('utf-8'), method='POST'), timeout=15)
        except Exception as e: print('ntfy fail', e)
def webpush_all(msgs):
    """Direct WOLF Trade notifications (Web Push) to every phone that turned them on in the app. Needs PUSH_URL, PUSH_KEY, VAPID_PRIV."""
    msgs = globals().get('phone_only', lambda m: m)(msgs)   # BUY / SELL only on the phone (rest stays in the inbox)
    globals().get('ntfy_all', lambda m: None)(msgs)   # backup channel (tests exec this function alone)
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
        np = s.get('np') or {}   # this phone's alert settings (levels, every SELL, quiet); empty = everything as before
        for m in msgs:
            if s.get('fav') and m.get('sym') not in s['fav'] and os.environ.get('PUSH_FAV_ONLY') == '1': continue
            held = isinstance(pos, list) and m.get('pid') in pos
            if m.get('lv') and isinstance(np.get('lv'), list) and m['lv'] not in np['lv'] and not held: continue   # this phone switched this level off (its own trades always come)
            if m.get('kind') == 'sell' and isinstance(pos, list) and not held and not np.get('allsell'): continue   # SELL only to phones that bought this trade, unless the phone asked for every SELL
            mm = dict(m); mm.pop('lv', None); mm['body'] = globals().get('disc', lambda b: b)(m.get('body'))
            if m.get('kind') == 'sell' and held: mm['title'] = m['title'].replace('SELL', 'SELL your', 1)
            if np.get('quiet'): mm['silent'] = True
            try: webpush(subscription_info=s['sub'], data=json.dumps(mm), vapid_private_key=priv, vapid_claims={'sub': 'mailto:noreply@wolf-trade.app'}, ttl=3600)
            except Exception as e:
                if getattr(getattr(e, 'response', None), 'status_code', 0) in (404, 410): gone.append(s['id']); break
                print('push fail', e)
    print('push sent to', len(subs), 'phones,', len(msgs), 'messages')
    if gone:
        try: urllib.request.urlopen(urllib.request.Request(url.rstrip('/') + '/gone', data=json.dumps({'ids': gone}).encode(), method='POST', headers={'X-Key': key, 'Content-Type': 'application/json'}), timeout=20)
        except Exception: pass
