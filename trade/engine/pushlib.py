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
    msgs = [look(m) for m in msgs]
    if path is None:
        if os.environ.get('GITHUB_ACTIONS') != 'true': return
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'alerts.json')
    import time
    try: old = json.load(open(path)).get('items', [])
    except Exception: old = []
    at = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    new = [dict(at=at, title=m.get('title', ''), body=disc(m.get('body', '')), sym=m.get('sym'), kind=m.get('kind'), lv=m.get('lv'), url=m.get('url'),
                **{k: m[k] for k in ('pid', 'src', 'ev') if m.get(k)}) for m in msgs]   # pid, src and ev ([[name, way, rule], ...]) are for the message record (msglog.py)
    # the models job hands its messages in twice (once itself, once from its workflow, minutes later): the same text within 45 minutes is one message
    near = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(time.time() - 2700)); had = {(x.get('title'), x.get('sym'), x.get('body')) for x in old if x.get('at', '') >= near}
    new = [x for x in new if (x['title'], x['sym'], x['body']) not in had]
    try:
        with open(path + '.tmp', 'w') as f: json.dump(dict(at=at, items=(new[::-1] + old)[:300]), f, ensure_ascii=False, separators=(',', ':'))
        os.replace(path + '.tmp', path)
    except Exception as e: print('alert log fail', e)
def reached(counts, path=None, jumps=None):
    """Three-week test (owner, 29 Dec 2026): how many phones took a message, {title: n}, is written beside it in the shared list. Only the number, never which phone.
    jumps = {symbol: n} for the names of a joined jump message (each jump stands in the list by itself, up to a day before)."""
    if path is None:
        if os.environ.get('GITHUB_ACTIONS') != 'true': return
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'alerts.json')
    import time
    try:
        S = json.load(open(path)); near, day = (time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(time.time() - s)) for s in (2700, 90000)); left = dict(counts)
        for x in S.get('items', []):
            if x.get('at', '') >= near and x.get('title') in left: x['phones'] = left.pop(x['title'])
            elif x.get('at', '') >= day and 'radar=' in str(x.get('url')) and x.get('sym') in (jumps or {}) and 'phones' not in x: x['phones'] = jumps[x['sym']]
        with open(path + '.tmp', 'w') as f: json.dump(S, f, ensure_ascii=False, separators=(',', ':'))
        os.replace(path + '.tmp', path)
    except Exception as e: print('phone count fail', type(e).__name__)
# owner 18 Dec 2026 17:15 Oslo: "notification faghat vase kharid va forosh biad felan" = phone pushes ONLY for BUY and SELL for now.
# Game plan, trade-time reminder, near stop/target, weekly review, radar, AI panic, news, oil shadow: inbox only (log_alerts keeps them).
# Her own price-line alerts (owncheck.py) send directly and stay on. PUSH_ALL_KINDS=1 brings every kind back.
PHONE_KINDS = ('buy', 'sell')
# owner 28 Dec 2026: "send me everything, I decide in the end" = every kind of signal also reaches a phone whose info alerts are on
# (np.turn, the switch in the app's bell). Marked info=1 by the sender, or known here by the title (the model jobs run from the private engine).
# Not signals, so still inbox only: game plan, trade-time reminder, weekly review, news.
INFO_TITLES = ('🎯 Near target', '⚠️ Near stop', '🪽 Hermes setup', '⌛ Hermes setup over')
OWN_TITLES = ('🎯 Near target', '⚠️ Near stop')   # about an open trade: only for a phone that logged it
def is_info(m): return m.get('kind') not in PHONE_KINDS and bool(m.get('info') or str(m.get('title') or '').startswith(INFO_TITLES))
def phone_only(msgs):
    if os.environ.get('PUSH_ALL_KINDS') == '1': return list(msgs or [])
    return [m for m in (msgs or []) if m.get('kind') in PHONE_KINDS or is_info(m)]
def look(m):
    """Owner (23 and 28 Dec 2026): WOLF signals, it never orders. A buy alert of any rule says 'take a look', as the app and the other rules already do. SELL is unchanged."""
    t = str(m.get('title') or ''); r = re.match(r'(?:🟢|🧪) BUY (?:NOW · )?(\S+)', t)
    if m.get('kind') != 'buy' or not r: return m
    x = r.group(1); m = dict(m); m['title'] = f"👀 Take a look: {x}" + t[r.end():]
    b = re.sub(rf'^Buy (?:{re.escape(x)} )?now (~[\d.,]*\d)', lambda q: f"{x} reached this rule's buy point, {q.group(1)}. A look, not a buy call. You decide", str(m.get('body') or ''), count=1)
    m['body'] = b; return m
def trade_of(m):
    """The model trade a message is about (its id is in the link), for alerts that carry no pid."""
    if m.get('pid'): return m['pid']
    r = re.search(r'[?&]mt=([^&#]+)', str(m.get('url') or '')); return r.group(1) if r else None
RULE = {'tps': 'WOLF 90', '30m': 'Scalp', '4h': 'Trend 4h', '4hb': 'Trend 4h', '8h': 'Crypto 8h'}
COIN = set('BTC ETH SOL XRP BNB ADA DOGE AVAX LINK LTC DOT TRX BCH XLM NEAR'.split())   # the coins of WOLF Crypto (m4.py)
def not_mine(m, pos):
    """A phone that asked for every SELL gets one for a name it holds only by ANOTHER rule: the first line then says so (30 Dec 2026).
    The app's page of that name says Keep at the same moment, so "Sell now" on the phone read as a contradiction. None = nothing to add."""
    if m.get('kind') != 'sell' or not isinstance(pos, list) or not m.get('sym') or m.get('pid') in pos: return None
    mine = [str(p).split('|') for p in pos if str(p).split('|')[0] == m['sym'] and len(str(p).split('|')) > 1]
    if not mine: return None
    nm = sorted({('WOLF Crypto' if q[0] in COIN else 'WOLF Swing') if q[1].startswith('m4') else RULE.get(q[1], 'another rule') for q in mine})
    return f"Not your trade: you hold {m['sym']} by {' and '.join(nm)}, that rule tells you itself when to sell."
# ---- ntfy (security review 3, 19 Dec 2026) ----
# A topic on ntfy.sh is PUBLIC: whoever knows (or guesses) its name reads every alert sent to it, and taking a phone's WOLF access
# back does not stop that. The old topic name was shared with several people. So:
#  - ntfy is the OWNER's own opt-in backup only. It is used only when the topic is a long random name (22+ letters and digits) or
#    when it is locked with an ntfy access token (NTFY_TOKEN). A short or word-like name is refused and nothing is sent.
#  - only BUY and SELL go there, as ONE short line (the owner's rule for the phone). The full text stays in the app.
def ntfy_strong(t):
    t = t or ''
    return bool(re.fullmatch(r'[A-Za-z0-9_-]{22,64}', t)) and len(set(t)) >= 10 and bool(re.search(r'[0-9]', t)) and bool(re.search(r'[A-Za-z]', t))
def one_line(body, kind):
    """One short line for a phone alert (same idea as the app's own notification line): BUY = what, price, stop; SELL = sell + result."""
    L = [x.strip() for x in str(body or '').split('\n')]
    L = [x for x in L if x and not re.match(r'(Not financial advice|X1, not advice|Not advice)', x, re.I)]
    if not L: return ''
    if kind == 'buy':
        o = re.sub(r'\.? A look, not a buy call\.?( You decide\.?)?', '', re.sub(r'\s+now\s+', ' ', L[0], flags=re.I), flags=re.I)
        stop = lambda x: re.search(r'stop(?:-loss)?:?\s+[~$]*(\d[\d,]*\.?\d*)', x, re.I)   # the number right after the word stop
        st = None if stop(L[0]) else next((stop(x) for x in L[1:] if stop(x)), None)
        if st: o += ' · stop ' + st.group(1)
    elif kind == 'sell':
        r = re.search(r'result (?:about )?([+\-−]?\d[\d.]*%)', ' '.join(L), re.I)
        o = re.sub(r'\s+now\s+', ' ', L[0], flags=re.I) + (' · result ' + r.group(1) if r else '')
    else:
        o = L[0]
    o = re.sub(r'\s+', ' ', o).strip()
    return o if len(o) <= 120 else o[:117].rsplit(' ', 1)[0] + '…'
_ntfy_warned = []
def ntfy_all(msgs):
    """The owner's own backup channel: BUY and SELL only, one short line, only to an unguessable or token-locked topic. Only on the GitHub runner."""
    topic = os.environ.get('NTFY_TOPIC', '').strip(); tok = os.environ.get('NTFY_TOKEN', '').strip()
    msgs = [m for m in (msgs or []) if m.get('kind') in PHONE_KINDS]
    if not (msgs and topic) or os.environ.get('GITHUB_ACTIONS') != 'true': return
    if not tok and not ntfy_strong(topic):
        if not _ntfy_warned: _ntfy_warned.append(1); print('ntfy OFF: the topic name is short or guessable (anyone could read the alerts). Use a long random name.')
        return
    import urllib.parse as up
    base = os.environ.get('NTFY_URL', 'https://ntfy.sh').strip().rstrip('/') or 'https://ntfy.sh'
    for m in msgs:
        try:
            q = up.urlencode(dict(title=m.get('title', 'WOLF Trade'), priority='5', click=m.get('url') or 'https://mandanamkl-eng.github.io/wolf/trade/'))
            h = {'Authorization': 'Bearer ' + tok} if tok else {}
            urllib.request.urlopen(urllib.request.Request(f'{base}/{topic}?{q}', data=one_line(m.get('body'), m.get('kind')).encode('utf-8'), method='POST', headers=h), timeout=15)
        except Exception as e: print('ntfy fail', type(e).__name__)
# ---- phone lock for alerts (security review 3) ----
def gate_ids():
    """Ids of the phones that have WOLF access right now, asked from the WOLF server (the job proves itself with its GitHub identity,
    the same way as for the data vault). None = could not ask (no job identity here, or the server did not answer)."""
    try:
        if not os.environ.get('ACTIONS_ID_TOKEN_REQUEST_URL'): return None
        import sys
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import vault
        j = json.loads(vault.call('/vault/devices', tries=2))
        return set(j['ids']) if j.get('ok') and isinstance(j.get('ids'), list) else None
    except Exception as e:
        print('phone list not available:', type(e).__name__); return None
KEEP_H = 24   # the last allowed list counts for this long when the WOLF server does not answer (judge and owner's coordinator, 29 Dec 2026)
def _keep_file():
    import tempfile
    return os.environ.get('WOLF_ACCESS_FILE') or os.path.join(tempfile.gettempdir(), '.wolf-access.json')   # on the job's own disk only: phone ids never go into the app data or the log
def access():
    """(ids, known). known True = the list of right now, or the last one the server gave in this job, at most 24 hours old.
    known False = no list at all: only SELL and STOP of a phone's own trades may go out (own_only)."""
    import time
    ids = gate_ids(); f = _keep_file()
    if ids is not None:
        try:
            fd = os.open(f + '.tmp', os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fd, 'w') as h: json.dump(dict(at=time.time(), ids=sorted(ids)), h)
            os.replace(f + '.tmp', f)
        except Exception as e: print('phone list not kept:', type(e).__name__)
        return ids, True
    try:
        k = json.load(open(f)); age = time.time() - float(k['at'])
        if 0 <= age <= KEEP_H * 3600 and isinstance(k['ids'], list):
            print(f'phone list: the server did not answer, using its list of {age / 3600:.1f} hours ago'); return set(k['ids']), True
    except Exception: pass
    print('phone list: none, only SELL and STOP of own trades go out'); return None, False
def own_only(s, m):
    """May this message go out while nobody can say who has access? Only the SELL, or the stop warning, of a trade this phone logged itself."""
    pos = s.get('pos')
    return isinstance(pos, list) and trade_of(m) in pos and (m.get('kind') == 'sell' or str(m.get('title') or '').startswith('⚠️ Near stop'))
def no_id(subs):
    """How many registered phones have no id (they would go silent if PUSH_ALLOW_LEGACY were switched off). A number only, the log is public."""
    n = sum(1 for s in subs if not s.get('dev')); print(f'phones registered without an id: {n} of {len(subs)}'); return n
def webpush_all(msgs):
    """Direct WOLF Trade notifications (Web Push) to every phone that turned them on in the app. Needs PUSH_URL, PUSH_KEY, VAPID_PRIV."""
    msgs = [globals().get('look', lambda m: m)(m) for m in globals().get('phone_only', lambda m: m)(msgs) or []]   # signals only on the phone (rest stays in the inbox)
    globals().get('ntfy_all', lambda m: None)(msgs)   # backup channel (tests exec this function alone)
    url, key, priv = os.environ.get('PUSH_URL', '').strip(), os.environ.get('PUSH_KEY', '').strip(), os.environ.get('VAPID_PRIV', '').strip()
    if not (msgs and url and key and priv): return
    try:
        from pywebpush import webpush, WebPushException
        rq = urllib.request.Request(url.rstrip('/') + '/subs', headers={'X-Key': key, 'User-Agent': 'wolf-engine'})
        subs = json.load(urllib.request.urlopen(rq, timeout=20)).get('subs', [])
    except Exception as e: print('push list fail', type(e).__name__); return
    # Phone lock (security review 3, 19 Dec 2026): an alert goes only to a phone that registered WITH its WOLF access key (the push
    # server keeps that phone's id as "dev") and that still has access now. A phone whose access was taken back gets nothing.
    # If the WOLF server cannot be asked right now, its last list counts for 24 hours; without one only SELL and STOP of a phone's own trades go out.
    # A registration without an id (made by an old app version) is skipped, unless PUSH_ALLOW_LEGACY=1 (only for the changeover days).
    ids, known = access(); no_id(subs); legacy = os.environ.get('PUSH_ALLOW_LEGACY') == '1'; skipped = 0
    try: import remind   # 28 Dec 2026: a phone whose sell reminder already said it does not hear it twice
    except Exception: remind = None
    gone = []; okn = badn = 0; rung = set(); took = {str(m.get('title') or ''): 0 for m in msgs if m.get('kind') != 'sell' and not str(m.get('title') or '').startswith(globals().get('OWN_TITLES', ()))}   # not for messages that follow one person's own trade   # 28 Dec 2026: the log says what was really handed over, not only how many phones exist
    for s in subs:
        if (s.get('dev') and ids is not None and s['dev'] not in ids) or (not s.get('dev') and not legacy): skipped += 1; continue
        hs = os.environ.get('PUSH_HOLD_SYM', '').upper()   # news drop warning (newspush.yml held=1): only phones that hold this symbol
        if hs and hs not in ({str(o.get('t', '')).upper() for o in (s.get('own') or []) if isinstance(o, dict)} | {str(p).split('|')[1].upper() for p in (s.get('pos') or []) if str(p).count('|') >= 1}): skipped += 1; continue
        pos = s.get('pos')   # list of trades this phone marked "I bought" (None = older app: gets every SELL as before)
        np = s.get('np') or {}   # this phone's alert settings (levels, every SELL, quiet); empty = everything as before
        for m in msgs:
            if not known and not own_only(s, m): continue
            if s.get('fav') and m.get('sym') not in s['fav'] and os.environ.get('PUSH_FAV_ONLY') == '1': continue
            held = isinstance(pos, list) and m.get('pid') in pos
            if globals().get('is_info', lambda m: False)(m):   # information: only a phone with info alerts on; near stop / near target only for the phone's own trade
                if not np.get('turn'): continue
                if str(m.get('title') or '').startswith(OWN_TITLES) and not (isinstance(pos, list) and trade_of(m) in pos): continue
            if m.get('own') and not held: continue   # 25 Dec 2026: a paused rule's SELL goes only to a phone that logged that very trade (also not to old registrations or 'every SELL')
            if m.get('lv') and isinstance(np.get('lv'), list) and m['lv'] not in np['lv'] and not held: continue   # this phone switched this level off (its own trades always come)
            if m.get('kind') == 'sell' and isinstance(pos, list) and not held and not np.get('allsell'): continue   # SELL only to phones that bought this trade, unless the phone asked for every SELL
            mm = dict(m); mm.pop('lv', None); mm.pop('names', None); mm['body'] = globals().get('disc', lambda b: b)(m.get('body'))
            if m.get('kind') == 'sell' and held: mm['title'] = m['title'].replace('SELL', 'SELL your', 1)
            nm = globals().get('not_mine', lambda m, p: None)(m, pos)
            if nm: mm['body'] = nm + '\n' + str(mm.get('body') or ''); mm['kind'] = 'info'   # 'info': the phone shows this first line, not "Sell now"
            if np.get('quiet'): mm['silent'] = True
            if remind and s.get('own') and remind.hold(s, m, trade_of(m) if 'trade_of' in globals() else m.get('pid')): continue
            try: webpush(subscription_info=s['sub'], data=json.dumps(mm), vapid_private_key=priv, vapid_claims={'sub': 'mailto:noreply@wolf-trade.app'}, ttl=3600); okn += 1; rung.add(s['id']); took[str(m.get('title') or '')] = took.get(str(m.get('title') or ''), 0) + 1; told = remind.mark(s, m) if remind and s.get('own') else []
            except Exception as e:
                badn += 1; told = []
                if getattr(getattr(e, 'response', None), 'status_code', 0) in (404, 410): gone.append(s['id']); break
                print('push fail', type(e).__name__, getattr(getattr(e, 'response', None), 'status_code', ''))   # never the full error: it can hold the phone's push address
            if told: s['fired'] = (s.get('fired') or []) + told; remind.store(url, key, s['id'], told)
    print(f"push: {len(subs) - skipped} phones registered, {len(msgs or [])} messages, {okn} accepted by the push service on {len(rung)} phones, {badn} refused" + (f' ({skipped} phones skipped: no WOLF access or old registration)' if skipped else ''))
    globals().get('reached', lambda c, **k: None)({m['title']: took[m['title']] for m in msgs if m.get('title') in took and m.get('kind') != 'sell'}, jumps={n: took[str(m.get('title') or '')] for m in msgs for n in m.get('names') or []})
    if gone:
        try: urllib.request.urlopen(urllib.request.Request(url.rstrip('/') + '/gone', data=json.dumps({'ids': gone}).encode(), method='POST', headers={'X-Key': key, 'Content-Type': 'application/json'}), timeout=20)
        except Exception: pass
