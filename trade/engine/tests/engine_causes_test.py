# -*- coding: utf-8 -*-
"""Engine causes found by the readers on 25 Dec 2026: a paused rule opens no new journal trade, the session clock knows
holidays and early closes, the Fed time comes from the New York clock, a coin is never loaded from another coin's Yahoo ticker.
python engine_causes_test.py <engine dir>"""
import sys, os, json, copy, datetime as dt
E_ = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..')); sys.path.insert(0, E_)
import wolfdata as W, journal as JN
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
U = dt.timezone.utc; S = lambda s: W.session(dt.datetime.fromisoformat(s).replace(tzinfo=U))
ok(S('2026-12-25T15:30') == 'closed', 'Christmas Day is closed: ' + S('2026-12-25T15:30'))
ok(S('2027-01-01T16:00') == 'closed' and S('2026-11-26T16:00') == 'closed', 'New Year and Thanksgiving are closed')
ok(S('2026-12-24T16:00') == 'reg' and S('2026-12-24T18:30') == 'post' and S('2026-12-24T22:30') == 'closed', 'early close 24 Dec: regular until 13:00 New York, late session until 17:00')
ok(S('2026-12-28T15:30') == 'reg' and S('2026-12-28T10:00') == 'pre' and S('2026-12-28T21:30') == 'post' and S('2026-12-26T16:00') == 'closed', 'an ordinary Monday and a Saturday are unchanged')
ok(W.fed_oslo('2026-12-16') == '20:00 Oslo' and W.fed_oslo('2027-03-17') == '19:00 Oslo' and W.fed_oslo('2027-11-03') == '19:00 Oslo', 'Fed decision 14:00 New York in Oslo time: ' + ' / '.join(W.fed_oslo(d) for d in ('2026-12-16', '2027-03-17', '2027-11-03')))
ok('20:00 Oslo' not in open(os.path.join(E_, 'focus.py'), encoding='utf8').read(), 'focus.py no longer writes a fixed 20:00')
try:
    import gapradar, pandas as pd
    g = lambda s: gapradar.session(pd.Timestamp(s, tz='America/New_York'))
    ok(g('2026-12-25 10:30') is None and g('2026-12-28 10:30') == 'reg' and g('2026-12-24 14:00') == 'post', 'Gap Radar uses the same clock')
except ImportError as e: print('gap radar clock not checked here:', e)
# ---- journal
old = dict(k='AAA|30m|2026-12-15 10:00', t='AAA', tf='30m', at='2026-12-15 10:00', px=10, out='2026-12-15 15:00', opx=10.2, r=1.8, why='sell')
J0 = dict(start='2026-12-01 00:00', open={'BBB|30mb|2026-12-23 10:00': dict(t='BBB', tf='30mb', at='2026-12-23 10:00', px=20, stop=18)}, closed=[copy.deepcopy(old)])
sig = lambda **k: dict(k)
items = {
 'NEW': dict(sym='NEW', sig={'30m': sig(state='hold', since='2026-12-28 10:00', entry=5, px=5.1, stop=4.5, pnl=2)}),            # bought after the day: not opened
 'SOLD': dict(sym='SOLD', sig={'30mb': sig(state='wait', last=dict(ev='sell', buy_at='2026-12-28 11:00', at='2026-12-28 15:00', entry=7, px=7.2, r=2.6, why='sell'))}),   # whole trade after the day: not logged
 'BBB': dict(sym='BBB', sig={'30mb': sig(state='wait', last=dict(ev='sell', buy_at='2026-12-23 10:00', at='2026-12-28 12:00', entry=20, px=21, r=4.8, why='sell'))}),      # open before the day: closed normally
 'TRD': dict(sym='TRD', sig={'4h': sig(state='hold', since='2026-12-28 09:30', entry=50, px=51, stop=40, pnl=2)}),                # a rule that is not paused: opened as before
 'EDGE': dict(sym='EDGE', sig={'30m': sig(state='hold', since='2026-12-25 15:30', entry=3, px=3.1, stop=2.7, pnl=3)})}            # the day before: still opened
J = JN.run(dict(items=items), copy.deepcopy(J0))
ks = set(J['open']); cl = {c['k']: c for c in J['closed']}
ok(not any(k.startswith('NEW|') for k in ks), 'a paused rule opens no journal trade bought on or after 26 Dec: ' + str(sorted(ks)))
ok(not any(k.startswith('SOLD|') for k in cl), 'and logs no finished trade that was bought after that day')
ok('BBB|30mb|2026-12-23 10:00' in cl and cl['BBB|30mb|2026-12-23 10:00']['r'] == 4.8 and not any(k.startswith('BBB|') for k in ks), 'a trade open before that day is closed by its own sell')
ok(any(k.startswith('TRD|4h|') for k in ks) and any(k.startswith('EDGE|30m|') for k in ks), 'other rules, and trades before the day, are opened as before')
o2 = cl.get(old['k']) or {}
ok(all(o2.get(k) == v for k, v in old.items()), 'an old row of the paused rule is neither removed nor rewritten')
ok(J['models']['30m'].get('no_new_from') == '2026-12-26' and J['models']['4h'].get('no_new_from') is None, 'the file says from which day the rule takes no trade')
src = open(os.path.join(E_, 'elcaro.py'), encoding='utf8').read()
ok("NO_YAHOO = {'ARB-USD'}" in src and 'if sym in NO_YAHOO: return sym, None' in src, 'Arbitrum is never loaded from Yahoo ARB-USD (another coin)')
print(f'engine causes: {P} passed, {F} failed'); sys.exit(1 if F else 0)
