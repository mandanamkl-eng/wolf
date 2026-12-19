# -*- coding: utf-8 -*-
"""Data-QA review 2 / 4 / 8 / 9: one official price (close vs live vs pre / after-market, with time and zone), market cards that say what
they are (fund vs real index level, official close, settlement, 24h), ISO times, honest rounding.   python3 test_data_prices.py [engine dir]"""
import sys, os, json
sys.path.insert(0, sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import pandas as pd
import wolfdata as W, pxsrc, gapradar as G, elcaro as E
P = F = 0
def ok(c, m):
    global P, F
    if c: P += 1
    else: F += 1; print('FAIL', m)
T = W.parse
# ---- clock
ok([W.session(T(x)) for x in ('2026-12-17T08:59:00Z', '2026-12-17T09:00:00Z', '2026-12-17T14:30:00Z', '2026-12-17T20:59:00Z', '2026-12-17T21:00:00Z', '2026-12-18T01:00:00Z', '2026-12-19T15:00:00Z')]
   == ['closed', 'pre', 'reg', 'reg', 'post', 'closed', 'closed'], 'US sessions from the New York clock (winter time)')
ok(W.session(T('2026-07-01T13:30:00Z')) == 'reg' and W.session(T('2026-07-01T13:29:00Z')) == 'pre', 'summer time handled')
ok([W.price_kind(T(x)) for x in ('2026-12-17T20:59:00Z', '2026-12-17T21:04:00Z', '2026-12-17T21:05:00Z', '2026-12-18T03:00:00Z', '2026-12-18T10:00:00Z', '2026-12-19T15:00:00Z')]
   == ['live', 'live', 'close', 'close', 'pre', 'close'], 'price kind: live until 16:05 New York, then the official close, pre-market apart')
ok(W.iso_wall('2026-12-17 09:30') == '2026-12-17T09:30:00-05:00' and W.iso_wall('2026-07-01 09:30') == '2026-07-01T09:30:00-04:00' and W.iso_wall('2026-12-17', W.NY, '16:00') == '2026-12-17T16:00:00-05:00'
   and W.iso_wall('2026-12-17T20:37:13Z') == '2026-12-17T20:37:13Z' and W.iso_wall('x') is None, 'wall clock -> ISO with offset')
# ---- px.json
idx = pd.to_datetime(['2026-12-15', '2026-12-16', '2026-12-17']).tz_localize(W.NY)
fr = {'SPY': pd.DataFrame({'Close': [700.1, 696.15, 719.14]}, index=idx), 'NVDA': pd.DataFrame({'Close': [127.0, 123.28, 137.77]}, index=idx), '^VIX': pd.DataFrame({'Close': [24.0, 25.1, 20.3]}, index=idx),
      'OLD': pd.DataFrame({'Close': [5.0, 5.1]}, index=idx[:2])}
last = {'SPY': 718.51, 'NVDA': 137.95, 'VIX': 20.28}; rc5 = {'SPY': 718.51, 'NVDA': 137.95}; coins = {'BTC': 46140.05}
def at(t, ses, l=last):
    now = T(t); inc = W.price_kind(now) == 'close'
    off = pxsrc.official_block(pxsrc.from_daily(fr, W.ny(now).strftime('%Y-%m-%d'), inc), now); return pxsrc.doc(now, ses, l, coins, off, rc5), off
d, off = at('2026-12-17T20:55:00Z', 'reg')
ok(d['kind'] == 'live' and d['px']['SPY'] == 718.51 and d['off']['d'] == '2026-12-16' and d['off']['c']['SPY'] == 696.15 and d['asof']['us'] == '2026-12-17T20:55:00Z', 'regular session: live price, yesterday official close alongside')
ok(pxsrc.need_official(off, T('2026-12-17T20:55:00Z')) is False, 'no extra download during the session')
d, off = at('2026-12-17T21:02:00Z', 'post', dict(last, NVDA=138.4))
ok(d['kind'] == 'last' and d['px']['NVDA'] == 137.95 and d['ext']['NVDA'] == 138.4 and d['asof']['us'] == '2026-12-17T16:00:00-05:00', '16:00-16:05: last regular trade, labelled last (not live), an after-hours print is never called the price')
dl = pxsrc.doc(T('2026-12-17T21:30:00Z'), 'post', dict(last, NVDA=138.4), coins, pxsrc.official_block(pxsrc.from_daily(fr, '2026-12-17', False), T('2026-12-17T21:30:00Z')), rc5)
ok(dl['kind'] == 'last' and dl['px']['SPY'] == 718.51 and dl['rc_src'] == 'last regular 5-minute trade', 'daily candle late: the price is labelled last, never called the official close')
d, off = at('2026-12-17T21:06:00Z', 'post', dict(last, NVDA=138.4))
ok(d['kind'] == 'close' and d['px']['SPY'] == 719.14 and d['px']['NVDA'] == 137.77 and d['rc']['SPY'] == 719.14, 'from 16:05 the stored price is the official close (SPY 719.14, NVDA 137.77): ' + str((d['px']['SPY'], d['px']['NVDA'])))
ok(d['asof']['us'] == '2026-12-17T16:00:00-05:00' and d['tz'] == W.NY and d['kinds'] == dict(us='close', crypto='live') and d['rc_src'] == 'official close', 'labelled: close, 16:00 New York as ISO, zone; coins stay live')
ok(d['ext'] == {'NVDA': 138.4, 'SPY': 718.51, 'VIX': 20.28} and d['ext_kind'] == 'post' and d['px']['BTC'] == 46140.05, 'after-hours trades kept apart from the official close')
ok(off['final'] is False and pxsrc.need_official(off, T('2026-12-17T21:06:00Z')) is True, '16:06: not final yet -> fetched again')
d, off = at('2026-12-17T21:20:00Z', 'post'); ok(off['final'] is True and pxsrc.need_official(off, T('2026-12-17T21:25:00Z')) is False, '16:20: final, cached for the evening')
ok('OLD' not in off['c'], 'a symbol without a candle on the closing day is not given a stale "close"')
d2, off2 = at('2026-12-18T10:00:00Z', 'pre', dict(last, NVDA=140.0))
ok(d2['kind'] == 'pre' and d2['px']['NVDA'] == 140.0 and d2['rc']['NVDA'] == 137.77 and off2['d'] == '2026-12-17' and pxsrc.need_official(off, T('2026-12-18T10:00:00Z')) is False, 'pre-market: pre price labelled pre, official price = yesterday close, no new download')
ok(pxsrc.need_official(None, T('2026-12-18T10:00:00Z')) and pxsrc.need_official(dict(off, d='2026-12-10'), T('2026-12-18T10:00:00Z')), 'missing or old block is fetched')
# ---- market cards
ET = 'America/New_York'
def bars(day, prices, start='09:30'):
    ix = pd.date_range(f'{day} {start}', periods=len(prices), freq='5min', tz=ET); return pd.DataFrame({'Close': prices, 'Volume': [1e5] * len(prices)}, index=ix)
reg = lambda a, b: [a + (b - a) * i / 77 for i in range(78)]
B = {'SPY': pd.concat([bars('2026-12-17', reg(700, 718.35)), bars('2026-12-17', [718.6, 718.9], '16:00')]), '^GSPC': bars('2026-12-17', reg(6650, 6820.5)),
     '^VIX': bars('2026-12-17', reg(25, 20.3)), 'CL=F': pd.concat([bars('2026-12-16', reg(77, 78.9)), bars('2026-12-17', reg(79, 80.62))]), 'BTC-USD': pd.concat([bars('2026-12-16', reg(45000, 45500)), bars('2026-12-17', reg(45600, 46140))])}
base = {'SPY': dict(c=696.15, d='2026-12-16', up=False, dv=1e9, p=-0.01), '^GSPC': dict(c=6602.0, d='2026-12-16'), '^VIX': dict(c=25.1, d='2026-12-16'), 'CL=F': dict(c=78.34, d='2026-12-16')}
offb = dict(d='2026-12-17', ts='2026-12-17T16:00:00-05:00', pd='2026-12-16', c={'SPY': 719.14, 'GSPC': 6821.3, 'VIX': 20.3}, pc={'SPY': 696.15, 'GSPC': 6602.0, 'VIX': 25.1}, final=True)
M = G.movers(B, base, pd.Timestamp('2026-12-17 16:10', tz=ET), off=offb); C = {c['t']: c for c in M['cards']}
s = C['SPY']; ok(s['px'] == 719.14 and s['kind'] == 'close' and s['ch'] == round(100 * (719.14 / 696.15 - 1), 2) == 3.3 and s['asof'] == '2026-12-17T16:00:00-05:00', 'SPY card after the close: official close 719.14, +3.30% close to close: ' + str((s['px'], s['ch'], s['kind'])))
ok(s['inst'] == 'etf' and s['etf'] == 'SPY' and s['tracks'] == 'S&P 500' and s['ix']['s'] == 'GSPC' and s['ix']['px'] == 6821.3 and s['ix']['ch'] == 3.32, 'the card says it is the SPY fund and carries the real index level: ' + str(s['ix']))
ok(s['ext'] == 718.9 and s['ext_kind'] == 'post', 'after-hours trade kept apart on the card')
ok(C['VIX']['inst'] == 'index' and C['VIX']['unit'] == 'pts' and C['VIX']['kind'] == 'close', 'VIX card is an index level in points')
o = C['OIL']; ok(o['inst'] == 'future' and o['ref_kind'] == 'settle' and o['ref'] == 78.34 and o['ch'] == round(100 * (80.62 / 78.34 - 1), 2) and 'ch24' in o, 'oil: change against the last settlement (78.34), 24h change kept apart: ' + str((o['ch'], o['ch24'])))
ok(C['BTC']['ref_kind'] == '24h' and C['BTC']['kind'] == 'live' and C['BTC']['inst'] == 'crypto', 'coin card: live, change over 24 hours (not "today")')
M = G.movers(B, base, pd.Timestamp('2026-12-17 15:00', tz=ET), off=dict(offb, d='2026-12-16')); s = {c['t']: c for c in M['cards']}['SPY']
ok(s['kind'] in ('live', 'post') and s['ref'] == 696.15 and s['ref_kind'] == 'prev_close', 'during the session: last trade against yesterday close')
m = G.message(dict(t='MU', g=12.0, ref=100.0, px=112.0, up=True, ses='reg', ai=True))
ok('3,024' in m['body'] and '317 past jumps' in m['body'] and 'Information, not a buy signal' in m['body'] and 'about +11%)' not in m['body'], 'radar text: sample sizes, no bare +11% claim')
# ---- honest rounding of forecast windows
r = W.rough_range(138.1, 0.0209, 5); ok(r == dict(lo=130, hi=146, step=2, n=5), 'rough window is rounded outward to a round step, no decimals: ' + str(r))
ok(W.nice(166.48) == 166 and W.nice(46061.1, 500, 'down') == 46000 and W.nice_step(0.00000388) == 5e-08, 'round steps for every price size')
f = E.fcast(dict(w0=0.0, f=[-1, -2, -1, 0, 1, 2, 1, 0, -1, -2, -1, 0]), [100 * 1.01 ** (i % 3) for i in range(60)])
ok(f and all(isinstance(t['lo'], (int, float)) and t['lo'] < f['px'] < t['hi'] and float(t['lo']) == round(t['lo'] / f['step']) * f['step'] for t in f['turns']) and [t['grow'] for t in f['turns']][:2] == [True, False] and 'f' not in f, 'forecast = windows around the price on round steps, growth / decline order kept, no wave values: ' + str(f))
o = E.sig_times(dict(bar='2026-12-17 13:30', since='2026-12-08 13:30', last=dict(ev='sell', why='stop', at='2026-12-12 09:30', buy_at='2026-12-08 13:30')), 'America/New_York')
ok(o['tz'] == 'America/New_York' and o['bar_ts'] == '2026-12-17T13:30:00-05:00' and o['since_ts'] == '2026-12-08T13:30:00-05:00' and o['last']['ts'] == '2026-12-12T09:30:00-05:00' and o['last']['buy_ts'] and o['last']['exit'] == 'stop', 'signal times carry their zone')
# ---- instruments
I = W.instrument
ok(I('TQQQ')['type'] == 'lev_etf' and I('TQQQ')['lev'] == 3 and 'leveraged' in I('TQQQ')['flags'] and 'resets every day' in I('TQQQ')['risk'][0], 'leveraged fund flagged with its factor and warning')
ok(I('BTC', 'BTC-USD')['type'] == 'crypto' and I('BTC', 'BTC-USD')['hours'] == '24x7' and I('VIX', '^VIX')['tradable'] is False and I('IBIT')['type'] == 'crypto_etf' and I('SPY')['index'] == 'GSPC' and I('NVDA')['type'] == 'stock', 'coin, index level, coin fund, index fund, stock')
print(f'data prices: {P} passed, {F} failed'); sys.exit(1 if F else 0)
