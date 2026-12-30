# -*- coding: utf-8 -*-
"""Send each NEW buy/sell signal (30m short + 4h swing, stocks); a SELL is sent only for a BUY that was sent once to the phone via ntfy.sh.  Usage: python notify.py elc.json sent.json"""
import json, os, sys, urllib.request, urllib.parse, datetime as _dt
topic = os.environ.get('NTFY_TOPIC', '').strip()
ONLY = [x for x in os.environ.get('NTFY_TFS', '').split(',') if x]
# Paused systems: no new BUY alerts (recorded as seen, never sent). SELLs still reach the phones that bought earlier.
# 30m is paused 2026-12-10: 85 BUY alerts in one day, live record not proven yet. Re-enable only after it passes a new test.
PAUSE = [x for x in os.environ.get('NTFY_PAUSE', '30m').split(',') if x]
d = json.load(open(sys.argv[1])); sp = sys.argv[2]
# 30 Dec 2026: no message for a ticker that now belongs to another company (SATS, see retired.json); every kind of message below reads these items
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import retired
d['items'] = {t: it for t, it in (d.get('items') or {}).items() if not retired.blocked(t)}
try: sent = json.load(open(sp))
except Exception: sent = []
# owner, 15 Dec 2026: users see only the trade type (Scalp / Swing / Trend / Invest) and duration, not the rule's internals
NM = {'tps': ('🔁 Swing · WOLF 90 ⭐⭐⭐', 0, '2-5 days'), '30m': ('⚡ Scalp ⭐⭐⭐', 0.5, '~1 trading day'), '4h': ('📈 Trend ⭐⭐⭐', 1.5, '~2 weeks'), '4hb': ('📈 Trend ⭐⭐', 1.5, '~2 weeks'), '8h': ('📈 Trend · crypto (experimental)', 2.0, '~2-3 weeks')}
EXP = {'tps': '84% closed in profit, +0.88% per trade on the money used (QQQ 2005-2026 past-price test, next-open entry, costs included)', '30m': '60% win', '4h': '60% win, about +0.67% per trade', '4hb': '57% win, about +1.08% per trade', '8h': '56% win, about +0.85% per trade after 2% costs'}
# every alert starts with the app level it belongs to, so people know where to look
# tested win % and average result per trade (same sources as EXP); calendar days until the rule's time limit closes the trade
EXPN = {'30m': (60, None), '4h': (60, 0.67), '4hb': (57, 1.08), '8h': (56, 0.85)}
MAXD = {'30m': 2, '4h': 21, '4hb': 21, '8h': 30}
# data-QA review 1 (19 Dec 2026): a win rate is never shown without the test it comes from
TESTP = {'30m': '60 days of data only', '4h': 'about 2 years of data, 876 trades', '4hb': 'about 2 years of data, 2,805 trades', '8h': 'June 2025 to October 2026, 75 trades in only 9 separate periods, too few to count on'}
LEVEL = {'tps': '🌱 SIMPLE · ', '4h': '📈 ADVANCED · ', '4hb': '📈 ADVANCED · ', '30m': '🎯 PRO · ', '8h': '🎯 PRO · '}
PUSH = []
# security review 3 (19 Dec 2026): ntfy and the phone-lock check live in pushlib (one place). ntfy = the owner's own opt-in backup,
# BUY and SELL only, one short line, only to a long random or token-locked topic; nothing here posts to ntfy directly any more.
try:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from pushlib import access, own_only, no_id, not_mine, ntfy_all as _ntfy
except Exception:   # without the phone lock nothing goes out
    _ntfy = lambda m: None; access = lambda: (None, False); own_only = lambda s, m: False; no_id = len; not_mine = lambda m, p: None
def webpush_all(msgs):
    """Direct WOLF Trade notifications (Web Push) to every phone that turned them on in the app. Needs PUSH_URL, PUSH_KEY, VAPID_PRIV."""
    url, key, priv = os.environ.get('PUSH_URL', '').strip(), os.environ.get('PUSH_KEY', '').strip(), os.environ.get('VAPID_PRIV', '').strip()
    YEL = globals().get('YELLOW') or []
    if not ((msgs or YEL) and url and key and priv): return
    try:
        from pywebpush import webpush, WebPushException
        rq = urllib.request.Request(url.rstrip('/') + '/subs', headers={'X-Key': key, 'User-Agent': 'wolf-engine'})
        subs = json.load(urllib.request.urlopen(rq, timeout=20)).get('subs', [])
    except Exception as e: print('push list fail', type(e).__name__); return
    # phone lock (same rule as pushlib.webpush_all): only phones that registered with their WOLF access key and still have access
    ids, known = access(); no_id(subs); legacy = os.environ.get('PUSH_ALLOW_LEGACY') == '1'; skipped = 0
    try: import remind   # 28 Dec 2026: a phone whose sell reminder already said it does not hear it twice
    except Exception: remind = None
    gone = []; okn = badn = 0; rung = set(); took = {str(m.get('title') or ''): 0 for m in msgs or []}; tooky = {e['sym']: 0 for e in YEL}   # 28 Dec 2026: the log says what was really handed over, not only how many phones exist
    for s in subs:
        if (s.get('dev') and ids is not None and s['dev'] not in ids) or (not s.get('dev') and not legacy): skipped += 1; continue
        pos = s.get('pos')   # list of trades this phone marked "I bought" (None = older app: gets every SELL as before)
        np = s.get('np') or {}   # this phone's alert settings (levels, every SELL, quiet); empty = everything as before
        nturn = 0; mine = []
        def count(m):   # how many phones took it (three-week test): the joined yellow message counts for each of its names
            if m in mine:
                for e in YEL:
                    if e['grp'] or e['sym'] in (s.get('fav') or []): tooky[e['sym']] += 1
            else: took[str(m.get('title') or '')] += 1
        if known and np.get('turn') and YEL:   # yellow line (owner 28 Dec 2026): everything of this run in ONE message; AI stocks and coins only
            import turnalarm
            mine = [turnalarm.yellow_message([dict(e, mine=e['sym'] in (s.get('fav') or [])) for e in YEL if e['grp'] or e['sym'] in (s.get('fav') or [])])]
        for m in [x for x in mine if x] + list(msgs or []):
            if m.get('turn') and m not in mine:   # turn alarm (owner 23 + 25 Dec 2026): only a phone that switched it on; AI stocks, coins and the phone's own watchlist; at most 3 in one run
                if not np.get('turn') or not (m.get('grp') or m.get('sym') in (s.get('fav') or [])) or nturn >= 3: continue
                nturn += 1
            if not known and not own_only(s, m): continue
            if s.get('fav') and m.get('sym') not in s['fav'] and os.environ.get('PUSH_FAV_ONLY') == '1': continue
            held = isinstance(pos, list) and m.get('pid') in pos
            if m.get('own') and not held: continue   # 25 Dec 2026: a paused rule's SELL goes only to a phone that logged that very trade (also not to old registrations or 'every SELL')
            if m.get('lv') and isinstance(np.get('lv'), list) and m['lv'] not in np['lv'] and not held: continue   # this phone switched this level off (its own trades always come)
            if m.get('kind') == 'sell' and isinstance(pos, list) and not held and not np.get('allsell'): continue   # SELL only to phones that bought this trade, unless the phone asked for every SELL
            mm = dict(m); mm.pop('lv', None)
            if m.get('kind') == 'sell' and held: mm['title'] = m['title'].replace('SELL', 'SELL your', 1)
            nm = globals().get('not_mine', lambda m, p: None)(m, pos)
            if nm: mm['body'] = nm + '\n' + str(mm.get('body') or ''); mm['kind'] = 'info'   # 'info': the phone shows this first line, not "Sell now"
            if np.get('quiet'): mm['silent'] = True
            if remind and s.get('own') and remind.hold(s, m, m.get('pid')): continue
            try: webpush(subscription_info=s['sub'], data=json.dumps(mm), vapid_private_key=priv, vapid_claims={'sub': 'mailto:noreply@wolf-trade.app'}, ttl=3600); okn += 1; rung.add(s['id']); count(m); told = remind.mark(s, m) if remind and s.get('own') else []
            except Exception as e:
                badn += 1; told = []
                if getattr(getattr(e, 'response', None), 'status_code', 0) in (404, 410): gone.append(s['id']); break
                print('push fail', type(e).__name__, getattr(getattr(e, 'response', None), 'status_code', ''))
            if told: s['fired'] = (s.get('fired') or []) + told; remind.store(url, key, s['id'], told)
    print(f"push: {len(subs) - skipped} phones registered, {len(msgs or [])} messages, {okn} accepted by the push service on {len(rung)} phones, {badn} refused" + (f' ({skipped} phones skipped: no WOLF access or old registration)' if skipped else ''))
    for m in msgs or []: m['phones'] = took[str(m.get('title') or '')]
    for e in YEL: e['phones'] = tooky[e['sym']]
    try: from pushlib import reached; reached({str(m.get('title') or ''): m['phones'] for m in msgs or [] if m.get('kind') == 'buy'})
    except Exception as e: print('phone count fail', type(e).__name__)
    if gone:
        try: urllib.request.urlopen(urllib.request.Request(url.rstrip('/') + '/gone', data=json.dumps({'ids': gone}).encode(), method='POST', headers={'X-Key': key, 'Content-Type': 'application/json'}), timeout=20)
        except Exception: pass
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
            # coordinator's choice for the owner, 25 Dec 2026 (she can say no before the live move): the app shows WOLF 90 as
            # "Look · test passed · no stop", so the phone says the same. The alert still arrives with every line; SELL is unchanged.
            title = f"👀 Take a look: {t} · 🏆 WOLF 90 · part {u} of 4"
            # owner, 15 Dec 2026: two alerts per trade (BUY with everything, then SELL). Numbers re-tested 15 Dec 2026 with next-open entry and costs.
            msg = (f"{t} reached WOLF 90's buy point, ~{l['px']} (part {u} of 4). A look, not a buy call. You decide.\n"
                   f"This rule passed WOLF's test, but it has no safety stop. If you still buy, WOLF's own test buys in small parts:\n"
                   f"🛑 Safety stop: none. In the test it was down 12% to 24% at worst before it came back, so keep the amount small\n"
                   f"🎯 When to sell: when the price has bounced back (+{s.get('avg', 0.88)}% on average in the test). WOLF sends a SELL alert if you told the app that you bought\n"
                   f"💰 Amount: {money}% of the money set aside for WOLF 90\n"
                   f"📊 Tested on old prices, costs included ({(s.get('bt') or 'QQQ 2005-2026').replace('backtest ', '').replace('past-price test ', '').replace(', costs in', '')}): {s.get('win', 84)}% ended in profit, worst trade {s.get('worst', -7)}%. Not real trades, not a promise.\n"
                   f"⏱ Usually 2 to 5 days. {'The next part comes only if it closes lower. ' if u < 4 else 'This is the last part. '}Never with borrowed money.")
            tags = 'trophy'
        else:
            title = f"🔴 SELL {t} · 🏆 WOLF 90"
            r = l.get('r')
            msg = (f"Sell everything in {t} now ~{l['px']}\nWhy: the price has bounced back, the point where this rule sells\n"
                   f"WOLF counted from {l.get('entry')} on average. Result about {r}% after 0.2% costs")
            tags = 'trophy'
        pid = f"{t}|tps"; kind = 'buy' if l['ev'] == 'buy' else 'sell'
        if topic: _ntfy([dict(title=title, body=msg, kind=kind, url=f'https://mandanamkl-eng.github.io/wolf/trade/#{t}')])
        PUSH.append(dict(lv='S', title=LEVEL['tps'] + title, body=msg, url=f'https://mandanamkl-eng.github.io/wolf/trade/?{kind}=' + urllib.parse.quote(pid) + f'#{t}', sym=t, pid=pid, kind=kind, sz=[0.1, 0.2, 0.3, 0.4][l.get('unit', 1) - 1] if kind == 'buy' else 1))
        sent.append(k); print('sent', k)
        continue
    if s['state'] == 'buy' and tf in PAUSE:
        sent.append(k); print('paused, not sent', k); continue
    if s['state'] == 'buy':
        # owner, 25 Dec 2026 ("bale"): the phone says what the app says. These rules have not passed WOLF's bar for a buy call,
        # so the alert still arrives, as "take a look"; the decision is the person's. SELL and stop alerts are unchanged.
        title = f"👀 Take a look: {t} · {nm}"
        # owner, 15 Dec 2026: every BUY alert is a full, simple trade card: buy, stop-loss, expected result, how long, when the SELL comes.
        # The numbers are the rule's own tested values (EXPN) and its fixed stop/max hold in elcaro.sig; nothing new is invented here.
        win, avg = EXPN.get(tf, (None, None)); px = s['px']; stp = s.get('stop')
        by = (_dt.datetime.now(_dt.timezone.utc) + _dt.timedelta(days=MAXD.get(tf, 14))).strftime('%a %d %b')
        # BUY = price, stop-loss, take profit, amount, tested win %, how long (owner, 15 Dec 2026). These rules sell on a signal, not a fixed price,
        # so the take-profit line shows the tested average as a guide; the 💰 line is replaced on the phone by the person's own amount (sw.js).
        msg = (f"{t} reached this rule's buy point, ~{px}. A look, not a buy call. You decide.\n"
               f"This rule is not proven well enough for WOLF to say buy. If you still buy:\n"
               f"🛑 Stop-loss: {stp}{f' (-{round(100 * (1 - stp / px))}%)' if stp else ''}. Sell if it falls to this price; set it at your broker\n"
               f"🎯 When to sell: WOLF sends a SELL alert if you told the app that you bought\n"
               f"💰 Amount: about 10% of your trading money\n"
               f"📊 Tested on old prices ({TESTP.get(tf, 'about 2 years of data')}): {win}% ended in profit{f', {avg:+}% on average after {2 if tf == "8h" else 0.2}% costs' if avg else ''}. Not real trades, not a promise.\n"
               f"⏱ Usually {hold.replace('~', 'about ')}. WOLF's own test closes it on {by} at the latest\n"
               f"Never with borrowed money.")
        tags = 'chart_with_upwards_trend'
    else:
        if f"{t}|{tf}|buy|{s['last'].get('buy_at')}" not in sent:   # only send a SELL for a BUY we sent
            sent.append(k); continue
        title = f"🔴 SELL {t} · {nm}"
        why = {'sell': 'the point came where this rule sells', 'stop': 'it fell to the stop-loss price', 'time': 'the longest holding time is over'}.get(s['last'].get('why'), '')
        r = s['last'].get('r')
        if s['last'].get('why') == 'stop': title = f"🛑 STOP {t} · {nm}"
        msg = f"Sell {t} now ~{s['last']['px']}\nWhy: {why}\nWOLF counted from {s['last'].get('entry')}. {f'Result about {r - 1.8:+.1f}% after 2% costs (as on eToro), {r:+.1f}% with 0.2% costs' if tf == '8h' and r is not None else f'Result about {r}% after 0.2% costs'}"
        tags = 'chart_with_downwards_trend'
    if topic and tf not in PAUSE: _ntfy([dict(title=title, body=msg, kind='buy' if s['state'] == 'buy' else 'sell', url=f'https://mandanamkl-eng.github.io/wolf/trade/#{t}')])
    kind = 'buy' if s['state'] == 'buy' else 'sell'
    pid = f"{t}|{tf}|{s['last']['at'] if kind == 'buy' else s['last'].get('buy_at')}"   # one id per trade: the BUY time
    PUSH.append(dict(own=1 if tf in PAUSE else 0, lv={'4h': 'A', '4hb': 'A', '30m': 'P', '8h': 'P'}.get(tf), title=LEVEL.get(tf, '') + title, body=msg, url=f'https://mandanamkl-eng.github.io/wolf/trade/?{kind}=' + urllib.parse.quote(pid) + f'#{t}', sym=t, pid=pid, kind=kind, sz=1))
    sent.append(k); print('sent', k)
# owner 23 Dec 2026: turn alarm (Cycle and Momentum, 4h with daily, closed candles). A message about what happened, never a buy or sell.
try:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import turnalarm
    for k, m in turnalarm.msgs(d.get('items', {}), sent): PUSH.append(m); sent.append(k); print('turn', k)
except Exception as e: print('turn alarm fail', type(e).__name__, e)
# owner 28 Dec 2026: the yellow VOL line turned on 4h with daily (sigma of both in the text). Information only.
YELLOW = []; YINBOX = []   # YINBOX: AI stocks and coins, the same for everyone; names only on one phone's watchlist stay off the shared list
try:
    for ks, e in turnalarm.yellow_turns(d.get('items', {}), sent): YELLOW.append(e); sent.extend(ks)
    YINBOX = [dict(m, src='yellow') for m in [turnalarm.yellow_message([e for e in YELLOW if e['grp']])] if m]
    if YELLOW: print('yellow line', len(YELLOW), 'names', sum(1 for e in YELLOW if e['grp']), 'for every phone with info alerts on')
except Exception as e: print('yellow line fail', type(e).__name__, e)
try:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from pushlib import log_alerts; log_alerts([m for m in PUSH if not m.get('turn')] + YINBOX)   # the shared inbox holds signals for everyone; a turn alarm goes only to phones that asked for it
except Exception as e: print('alert log fail', e)
webpush_all(PUSH)
try:   # owner 28 Dec 2026: every message is saved with its price, to see later whether it was right (msglog.py). The chart turns are not in the shared list, so they are noted here, per name
    if os.environ.get('GITHUB_ACTIONS') == 'true':
        import msglog; _c = msglog.coins(); _at = msglog.iso(_dt.datetime.now(_dt.timezone.utc).timestamp())
        msglog.note(os.path.dirname(os.path.abspath(sp)), msglog.turns(YELLOW, PUSH, _at, _c))
except Exception as e: print('message record fail', type(e).__name__, e)
json.dump(sent[-3000:], open(sp, 'w'))
print(len(new), 'new signals')
