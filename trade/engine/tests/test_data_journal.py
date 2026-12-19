# -*- coding: utf-8 -*-
"""Data-QA review 2 / 4 / 20: one row per trade (4h + 4hb twins merged), the right model label, index levels out, ISO times, live record
on de-duplicated rows, replay adds nothing.   python3 test_data_journal.py [engine dir]"""
import sys, os, json, copy
sys.path.insert(0, sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import journal as JN
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
hold = lambda at, e, tf=None: dict(state='hold', since=at, entry=e, px=e * 1.05, pnl=5.0, stop=round(e * .8, 4), bar='2026-12-17 09:30')
sold = lambda b, at, e, x, why='sell': dict(state='wait', bar='2026-12-17 09:30', px=x, last=dict(ev='sell', why=why, buy_at=b, entry=e, at=at, px=x, r=round(100 * (x / e - 1 - .002), 2)))
D = dict(items={
    'EL':  dict(sym='EL', sig={'4h': hold('2026-12-11 09:30', 110.03), '4hb': hold('2026-12-11 09:30', 110.03)}),          # same buy from both models
    'NVDA': dict(sym='NVDA', sig={'4hb': hold('2026-12-08 13:30', 129.72)}),                                               # only the weaker model
    'JNJ': dict(sym='JNJ', sig={'30mb': hold('2026-12-17 11:30', 251.08)}),                                                # paused model
    'VIX': dict(sym='^VIX', sig={'30mb': hold('2026-12-11 13:00', 23.0)}),                                                 # index level: never a trade
    'BTC': dict(sym='BTC-USD', sig={'8h': hold('2026-12-10 08:00', 45000.0)}),
    'ZS':  dict(sym='ZS', sig={'30m': sold('2026-12-09 10:00', '2026-12-09 15:00', 100.0, 89.0, 'stop'), '30mb': sold('2026-12-09 10:00', '2026-12-09 15:00', 100.0, 89.0, 'stop')}),
    'QQQ': dict(sym='QQQ', sig={'tps': dict(state='wait', last=dict(ev='sell', at='2026-12-10', px=660.0, entry=650.0, r=1.54, units=2))})})
old = dict(start='2026-12-04 12:06', open={'VIX|30mb|2026-12-11 13:00': dict(t='VIX', tf='30mb', at='2026-12-11 13:00', px=23.0, stop=20.7, pnl=1),
                                             'UPS|4hb|2026-12-11 09:30': dict(t='UPS', tf='4hb', at='2026-12-11 09:30', px=111.08, stop=88.864, pnl=-1.05),
                                             'UPS|4h|2026-12-11 09:30': dict(t='UPS', tf='4h', at='2026-12-11 09:30', px=111.08, stop=88.864, pnl=-1.05)},
           closed=[dict(k='SATS|30mb|2026-12-04 13:30', t='SATS', tf='30mb', at='2026-12-04 13:30', px=78.16, out='2026-12-07 13:00', opx=73.23, r=-6.51, why='sell'),
                   dict(k='SATS|30m|2026-12-04 13:30', t='SATS', tf='30m', at='2026-12-04 13:30', px=78.16, out='2026-12-07 13:00', opx=73.23, r=-6.51, why='sell'),
                   dict(k='VIX|30mb|2026-12-08 03:30', t='VIX', tf='30mb', at='2026-12-08 03:30', px=22.0, out='2026-12-08 09:30', opx=23.0, r=4.3, why='time')])
J = JN.run(D, copy.deepcopy(old)); O = J['open']; C = J['closed']
ok(len([k for k in O if k.startswith('EL|')]) == 1 and 'EL|4h|2026-12-11 09:30' in O, 'EL: 4h + 4hb at the same candle -> one row under 4h: ' + str([k for k in O if k.startswith('EL')]))
ok(O['EL|4h|2026-12-11 09:30'].get('also') == ['4hb'], 'the merged row says which other model gave the same buy')
ok(len([k for k in O if k.startswith('UPS|')]) == 1 and O['UPS|4h|2026-12-11 09:30'].get('also') == ['4hb'], 'old duplicate rows (UPS) are merged')
ok(not any(k.startswith('VIX') for k in O) and not any(c['t'] == 'VIX' for c in C) and J['removed']['n'] == 2, 'VIX never in the journal, old VIX rows removed and counted')
n = O['NVDA|4hb|2026-12-08 13:30']; ok(n['name'] == 'Trend 4h' and n['stars'] == 2 and n['m'] == '4hb' and n['paused'] is False, 'NVDA row carries its own model: Trend 4h, 2 stars')
j = O['JNJ|30mb|2026-12-17 11:30']; ok(j['name'] == 'Scalp 30m' and j['paused'] is True and J['models']['30mb']['paused_since'] == '2026-12-10', 'a 30m row is labelled Scalp 30m and paused, not Swing 4h')
ok(n['ts'] == '2026-12-08T13:30:00-05:00' and O['BTC|8h|2026-12-10 08:00']['ts'] == '2026-12-10T08:00:00Z', 'entry time as ISO with its zone (New York for stocks, UTC for coins)')
ok(n['last'] == round(129.72 * 1.05, 6) or abs(n['last'] - 129.72 * 1.05) < 1e-6, 'open row keeps the price its pnl stands on') ; ok(n['last_bar'].endswith('-05:00'), 'and the candle of that price')
z = [c for c in C if c['t'] == 'ZS']; ok(len(z) == 1 and z[0]['tf'] == '30m' and z[0]['also'] == ['30mb'], 'a sell from both twins closes ONE row')
ok(z[0]['exit'] == 'stop' and z[0]['gap'] is True and z[0]['stop'] == 90.0, 'stop exit marked, and that it was passed in a gap (sold 89 under the stop 90)')
s = [c for c in C if c['t'] == 'SATS']; ok(len(s) == 1 and s[0]['exit'] == 'rule' and s[0]['ts_out'] == '2026-12-07T13:00:00-05:00', 'old closed twins merged; exit = rule; ISO exit time')
q = [c for c in C if c['t'] == 'QQQ']; ok(len(q) == 1 and q[0]['name'] == 'WOLF 90' and q[0]['ts'] == '2026-12-10T16:00:00-05:00', 'WOLF 90 ladder logged with the close time of its day')
ok(J['rec']['30m']['n'] == 2 and J['rec']['30m']['by'] == dict(rule=1, stop=1, time=0) and J['rec']['30m']['enough'] is False and J['rec']['30mb']['n'] == 2 and J['rec']['all']['n'] == 3, 'live record: each trade once in the total (3), and in the record of every model that made it: ' + str({k: v['n'] for k, v in J['rec'].items()}))
ok(J['start_ts'] == '2026-12-04T12:06:00Z' and J['at'].endswith('Z') and J['v'] == 2, 'file times are ISO with a zone')
a = (len(O), len(C)); J2 = JN.run(D, json.loads(json.dumps(J))); J3 = JN.run(D, json.loads(json.dumps(J2)))
ok(a == (len(J2['open']), len(J2['closed'])) == (len(J3['open']), len(J3['closed'])), 'replaying the same data adds nothing')
# the weaker model was logged first, the stronger one gives the same buy one run later -> still one row
D2 = dict(items={'KMI': dict(sym='KMI', sig={'4hb': hold('2026-12-11 09:30', 30.0)})}); Jx = JN.run(D2, dict(start='2026-12-04 12:06', open={}, closed=[]))
D2['items']['KMI']['sig']['4h'] = hold('2026-12-11 09:30', 30.0); Jx = JN.run(D2, Jx)
ok(len(Jx['open']) == 1 and list(Jx['open'].values())[0].get('also') == ['4h'], 'twin arriving later joins the existing row: ' + str(list(Jx['open'])))
D2['items']['KMI']['sig'] = {'4h': sold('2026-12-11 09:30', '2026-12-16 13:30', 30.0, 33.0), '4hb': sold('2026-12-11 09:30', '2026-12-16 13:30', 30.0, 33.0)}; Jx = JN.run(D2, Jx)
ok(len(Jx['open']) == 0 and len(Jx['closed']) == 1, 'and closes once')
print(f'data journal: {P} passed, {F} failed'); sys.exit(1 if F else 0)
