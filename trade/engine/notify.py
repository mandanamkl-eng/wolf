# -*- coding: utf-8 -*-
"""Send each NEW buy/sell signal (30m short + 4h swing, stocks); a SELL is sent only for a BUY that was sent once to the phone via ntfy.sh.  Usage: python notify.py elc.json sent.json"""
import json, os, sys, urllib.request, urllib.parse, datetime as _dt
topic = os.environ.get('NTFY_TOPIC', '').strip()
ONLY = [x for x in os.environ.get('NTFY_TFS', '').split(',') if x]
# Paused systems: no new BUY alerts (recorded as seen, never sent). SELLs still reach the phones that bought earlier.
# 30m is paused 2026-12-10: 85 BUY alerts in one day, live record not proven yet. Re-enable only after it passes a new test.
PAUSE = [x for x in os.environ.get('NTFY_PAUSE', '30m').split(',') if x]
d = json.load(open(sys.argv[1])); sp = sys.argv[2]
try: sent = json.load(open(sp))
except Exception: sent = []
# owner, 15 Dec 2026: users see only the trade type (Scalp / Swing / Trend / Invest) and duration, not the rule's internals
NM = {'tps': ('🔁 Swing · WOLF 90 ⭐⭐⭐', 0, '2-5 days'), '30m': ('⚡ Scalp ⭐⭐⭐', 0.5, '~1 trading day'), '4h': ('📈 Trend ⭐⭐⭐', 1.5, '~2 weeks'), '4hb': ('📈 Trend ⭐⭐', 1.5, '~2 weeks'), '8h': ('📈 Trend · crypto (experimental)', 2.0, '~2-3 weeks')}
EXP = {'tps': '84% closed in profit, +0.9% per trade on the money used (QQQ 2005-2026 past-price test, next-open entry, costs included)', '30m': '60% win', '4h': '62% win, about +1.5% per trade', '4hb': '57% win, about +1.1% per trade', '8h': '54% win, about +5% per trade'}
# every alert starts with the app level it belongs to, so people know where to look
# tested win % and average result per trade (same sources as EXP); calendar days until the rule's time limit closes the trade
EXPN = {'30m': (60, None), '4h': (62, 1.55), '4hb': (57, 1.1), '8h': (54, 5.0)}
MAXD = {'30m': 2, '4h': 21, '4hb': 21, '8h': 30}
# data-QA review 1 (19 Dec 2026): a win rate is never shown without the test it comes from
TESTP = {'30m': '60 days of data only', '4h': 'about 2.7 years of data, 1,258 trades on 72 buy days', '4hb': 'about 2 years of data, sample size not recorded', '8h': 'experimental, sample size not recorded'}
LEVEL = {'tps': '🌱 SIMPLE · ', '4h': '📈 ADVANCED · ', '4hb': '📈 ADVANCED · ', '30m': '🎯 PRO · ', '8h': '🎯 PRO · '}
PUSH = []
# security review 3 (19 Dec 2026): ntfy and the phone-lock check live in pushlib (one place). ntfy = the owner's own opt-in backup,
# BUY and SELL only, one short line, only to a long random or token-locked topic; nothing here posts to ntfy directly any more.
try:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from pushlib import gate_ids, ntfy_all as _ntfy
except Exception:
    _ntfy = lambda m: None
def webpush_all(msgs):
    """Direct WOLF Trade notifications (Web Push) to every phone that turned them on in the app. Needs PUSH_URL, PUSH_KEY, VAPID_PRIV."""
    url, key, priv = os.environ.get('PUSH_URL', '').strip(), os.environ.get('PUSH_KEY', '').strip(), os.environ.get('VAPID_PRIV', '').strip()
    if not (msgs and url and key and priv): return
    try:
        from pywebpush import webpush, WebPushException
        rq = urllib.request.Request(url.rstrip('/') + '/subs', headers={'X-Key': key, 'User-Agent': 'wolf-engine'})
        subs = json.load(urllib.request.urlopen(rq, timeout=20)).get('subs', [])
    except Exception as e: print('push list fail', type(e).__name__); return
    # phone lock: the same rule as pushlib.webpush_all, word for word (23 Dec 2026: this copy had missed the 22 Dec fix; push_gate_test.py now runs both)
    ids = globals().get('gate_ids', lambda: None)(); skipped = 0
    if ids is None:
        print('Web Push: cannot verify current phone access, no content sent')
        if not any(m.get('kind') == 'sell' for m in msgs): return
        ids = {s.get('dev') for s in subs if s.get('dev')}
        msgs = [dict(kind='note', title='WOLF', body='There is a new WOLF alert. Open WOLF to read it.')]
    gone = []
    for s in subs:
        if not s.get('dev') or s['dev'] not in ids: skipped += 1; continue
        pos = s.get('pos')   # list of trades this phone marked "I bought" (None = older app: gets every SELL as before)
        np = s.get('np') or {}   # this phone's alert settings (levels, every SELL, quiet); empty = everything as before
        nturn = 0
        for m in msgs:
            if m.get('turn'):   # turn alarm: only a phone that switched it on, only for names on its own watchlist, at most 3 in one run
                if not np.get('turn') or m.get('sym') not in (s.get('fav') or []) or nturn >= 3: continue
                nturn += 1
            if s.get('fav') and m.get('sym') not in s['fav'] and os.environ.get('PUSH_FAV_ONLY') == '1': continue
            held = isinstance(pos, list) and m.get('pid') in pos
            if m.get('lv') and isinstance(np.get('lv'), list) and m['lv'] not in np['lv'] and not held: continue   # this phone switched this level off (its own trades always come)
            if m.get('kind') == 'sell' and isinstance(pos, list) and not held and not np.get('allsell'): continue   # SELL only to phones that bought this trade, unless the phone asked for every SELL
            mm = dict(m); mm.pop('lv', None)
            if m.get('kind') == 'sell' and held: mm['title'] = m['title'].replace('SELL', 'SELL your', 1)
            if np.get('quiet'): mm['silent'] = True
            try: webpush(subscription_info=s['sub'], data=json.dumps(mm), vapid_private_key=priv, vapid_claims={'sub': 'mailto:noreply@wolf-trade.app'}, ttl=3600)
            except Exception as e:
                if getattr(getattr(e, 'response', None), 'status_code', 0) in (404, 410): gone.append(s['id']); break
                print('push fail', type(e).__name__, getattr(getattr(e, 'response', None), 'status_code', ''))
    print('push sent to', len(subs) - skipped, 'phones,', len(msgs), 'messages' + (f' ({skipped} skipped: no WOLF access or old registration)' if skipped else ''))
    if gone:
        try: urllib.request.urlopen(urllib.request.Request(url.rstrip('/') + '/gone', data=json.dumps({'ids': gone}).encode(), method='POST', headers={'X-Key': key, 'Content-Type': 'application/json'}), timeout=20)
        except Exception: pass
# judge 23 Dec 2026 (item 1, F): the app says BUY NOW only for rules whose test passed (claims tag "tested") and "Watching only" for the others.
# The alert must say the same, so a rule that is only watched sends no BUY. SELL alerts are untouched (someone may hold the trade).
PASS = None
try:   # 1. the claims file the app itself reads (claims.py writes it next to the data on every refresh)
    _m = json.load(open(os.path.join(os.path.dirname(os.path.abspath(sys.argv[1])), 'claims.json'))).get('models') or {}
    if any('buy' in v for v in _m.values()): PASS = {k for k, v in _m.items() if v.get('buy') is True}
except Exception: pass
if PASS is None:
    try:   # 2. no such file yet (or one from before 23 Dec 2026): the engine's own table, same bar
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from claims import PUBLIC as _CLM, can_buy as _can
        PASS = {k for k, v in _CLM.items() if _can(v)}
    except Exception as e:
        print('claims not readable, BUY gate off:', type(e).__name__)
print('rules that may send BUY:', sorted(PASS) if PASS is not None else 'gate off')
new = []
for t, it in d.get('items', {}).items():
    for tf, s in (it.get('sig') or {}).items():
        if tf not in NM or (ONLY and tf not in ONLY): continue   # 30mb (tier 1) is shown in the app only
        if tf == '4hb' and s.get('state') == 'buy' and ((it.get('sig') or {}).get('4h') or {}).get('state') == 'buy': continue   # the ⭐⭐⭐ alert already covers it
        if tf == 'tps':
            if s.get('state') in ('buy', 'sell') and s.get('last'):
                k = f"{t}|tps|{s['last']['ev']}|{s['last']['at']}|{s['last'].get('unit', '')}"
                if k not in sent: new.append((k, t, tf, s))
            continue
        if s.get('state') in ('buy', 'sell') and s.get('last'):
            k = f"{t}|{tf}|{s['last']['ev']}|{s['last']['at']}"
            if k not in sent: new.append((k, t, tf, s))
for k, t, tf, s in new:
    nm, sz, hold = NM.get(tf, (tf, 1, ''))
    if tf == 'tps':
        l = s['last']
        if l['ev'] == 'buy':
            u = l.get('unit', 1); money = [10, 20, 30, 40][u - 1]
            title = f"🏆 WOLF 90 · BUY {t} · step {u}/4"
            # owner, 15 Dec 2026: two alerts per trade (BUY with everything, then SELL). Numbers re-tested 15 Dec 2026 with next-open entry and costs.
            msg = (f"Buy {t} now ~{l['px']} (step {u} of 4: {money}% of the money set aside for this trade)\n"
                   f"🛑 Stop-loss: none yet (deepest dip in tests about -12% to -24%) - keep it small\n"
                   f"🎯 Take profit: SELL alert when RSI(2) crosses 70 (past-test average +{s.get('avg', 0.9)}%)\n"
                   f"💰 Amount: {money}% of the money set aside for WOLF 90\n"
                   f"📊 Past-price test with costs ({(s.get('bt') or 'QQQ 2005-2026').replace('backtest ', '').replace('past-price test ', '').replace(', costs in', '')}): {s.get('win', 84)}% closed in profit, worst trade {s.get('worst', -7)}%. A simulation, not a promise.\n"
                   f"⏱ Hold: usually 2-5 days. {'More steps only if it closes lower. ' if u < 4 else 'This is the last step. '}X1, not advice.")
            tags = 'trophy'
        else:
            title = f"🔴 SELL {t} · 🏆 WOLF 90"
            r = l.get('r')
            msg = (f"Sell everything in {t} now ~{l['px']}\nWhy: {'🏆 take profit reached - ' if (r or 0) > 0 else ''}RSI(2) crossed 70 (bounce done)\n"
                   f"Average cost {l.get('entry')} → result {r}%")
            tags = 'trophy'
        pid = f"{t}|tps"; kind = 'buy' if l['ev'] == 'buy' else 'sell'
        if topic: _ntfy([dict(title=title, body=msg, kind=kind, url=f'https://mandanamkl-eng.github.io/wolf/trade/#{t}')])
        PUSH.append(dict(lv='S', title=LEVEL['tps'] + title, body=msg, url=f'https://mandanamkl-eng.github.io/wolf/trade/?{kind}=' + urllib.parse.quote(pid) + f'#{t}', sym=t, pid=pid, kind=kind, sz=[0.1, 0.2, 0.3, 0.4][l.get('unit', 1) - 1] if kind == 'buy' else 1))
        sent.append(k); print('sent', k)
        continue
    if s['state'] == 'buy' and (tf in PAUSE or (PASS is not None and tf not in PASS)):   # paused, or watching only: no BUY alert, recorded as seen
        sent.append(k); print('paused, not sent', k); continue
    if s['state'] == 'buy':
        title = f"🟢 BUY {t} · {nm}"
        # owner, 15 Dec 2026: every BUY alert is a full, simple trade card: buy, stop-loss, expected result, how long, when the SELL comes.
        # The numbers are the rule's own tested values (EXPN) and its fixed stop/max hold in elcaro.sig; nothing new is invented here.
        win, avg = EXPN.get(tf, (None, None)); px = s['px']; stp = s.get('stop')
        by = (_dt.datetime.now(_dt.timezone.utc) + _dt.timedelta(days=MAXD.get(tf, 14))).strftime('%a %d %b')
        # BUY = price, stop-loss, take profit, amount, tested win %, how long (owner, 15 Dec 2026). These rules sell on a signal, not a fixed price,
        # so the take-profit line shows the tested average as a guide; the 💰 line is replaced on the phone by the person's own amount (sw.js).
        msg = (f"Buy {t} now ~{px}\n"
               f"🛑 Stop-loss: {stp}{f' (-{round(100 * (1 - stp / px))}%)' if stp else ''} - set it at your broker\n"
               f"🎯 Take profit: you get a SELL alert when it is time{f' (past-test average +{avg}%)' if avg else ''}\n"
               f"💰 Amount: about 10% of your trading money\n"
               f"📊 Past-price test ({TESTP.get(tf, 'about 2 years of data')}): {win}% closed in profit. A simulation, not a promise.\n"
               f"⏱ Hold: usually {hold}, sells by {by} at the latest\n"
               f"X1, not advice.")
        tags = 'chart_with_upwards_trend'
    else:
        if f"{t}|{tf}|buy|{s['last'].get('buy_at')}" not in sent:   # only send a SELL for a BUY we sent
            sent.append(k); continue
        title = f"🔴 SELL {t} · {nm}"
        why = {'sell': 'the tested sell signal came', 'stop': '🛑 stop-loss hit', 'time': 'time limit reached'}.get(s['last'].get('why'), '')
        r = s['last'].get('r')
        if s['last'].get('why') == 'sell' and (r or 0) > 0: why = '🏆 take profit reached - ' + why
        if s['last'].get('why') == 'stop': title = f"🛑 STOP {t} · {nm}"
        msg = f"Sell {t} now ~{s['last']['px']}\nWhy: {why}\nBought at {s['last'].get('entry')} → result {r}%"
        tags = 'chart_with_downwards_trend'
    if topic and tf not in PAUSE: _ntfy([dict(title=title, body=msg, kind='buy' if s['state'] == 'buy' else 'sell', url=f'https://mandanamkl-eng.github.io/wolf/trade/#{t}')])
    kind = 'buy' if s['state'] == 'buy' else 'sell'
    pid = f"{t}|{tf}|{s['last']['at'] if kind == 'buy' else s['last'].get('buy_at')}"   # one id per trade: the BUY time
    PUSH.append(dict(lv={'4h': 'A', '4hb': 'A', '30m': 'P', '8h': 'P'}.get(tf), title=LEVEL.get(tf, '') + title, body=msg, url=f'https://mandanamkl-eng.github.io/wolf/trade/?{kind}=' + urllib.parse.quote(pid) + f'#{t}', sym=t, pid=pid, kind=kind, sz=1))
    sent.append(k); print('sent', k)
# owner 23 Dec 2026: turn alarm (Cycle and Momentum, 4h with daily, closed candles). A message about what happened, never a buy or sell.
try:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import turnalarm
    for k, m in turnalarm.msgs(d.get('items', {}), sent): PUSH.append(m); sent.append(k); print('turn', k)
except Exception as e: print('turn alarm fail', type(e).__name__, e)
try:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from pushlib import log_alerts; log_alerts([m for m in PUSH if not m.get('turn')])   # the shared inbox holds signals for everyone; a turn alarm is personal (own watchlist)
except Exception as e: print('alert log fail', e)
webpush_all(PUSH)
json.dump(sent[-3000:], open(sp, 'w'))
print(len(new), 'new signals')
