"""Second half of the invented test data (build.py runs it): the signals, trades, record, news and companies around the invented prices, as they stand on
Thursday 17 Dec 2026, 21:37 Oslo. Nothing here is a real price, a real signal, a real headline or a real record. Usage: python3 scene.py <out folder>"""
import json, os, sys, zlib
import numpy as np, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..', '..')]
from prices import candles
import m4 as M4
OUT = os.path.abspath(sys.argv[1]); T = os.path.join(OUT, 'trade', 'data'); AT = '2026-12-17T20:41:00Z'; TZ = 'America/New_York'
get = lambda f: json.load(open(os.path.join(T, f + '.json')))
def put(f, o): json.dump(o, open(os.path.join(T, f + '.json'), 'w'), separators=(',', ':'), allow_nan=False)
def rng(*k): return np.random.default_rng(zlib.crc32('|'.join(map(str, k)).encode()))
R = lambda v: float(f'{float(v):.6g}')
e = get('elc'); it = e['items']; COINS = {t for t, x in it.items() if x.get('inst') in ('crypto', 'coin')} or set()
CAND = {s: json.load(open(os.path.join(T, 'c', s + '.json'))) for s in it if os.path.exists(os.path.join(T, 'c', s + '.json'))}
COINS |= {'BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'DOGE', 'LINK', 'BNB', 'AVAX', 'LTC', 'HYPE', 'NEAR', 'UNI', 'TIA', 'TAO', 'SUI', 'POL', 'OP', 'ARB', 'APT', 'DOT'}
FUNDS = {'SPY', 'QQQ', 'SMH', 'IWM', 'DIA', 'TQQQ', 'SOXL', 'IBIT', 'ETHA', 'GLD', 'XLK', 'TLT', 'VIX', 'XLF', 'XLE', 'ARKK'}
STOCKS = sorted(set(it) - COINS - FUNDS)
# 1. signals of this evening: three fresh ones of the 4-hour rule (PFE, ZTS, GD), one sold 30-minute trade (EVRG), open ones as the engine found them, no other new buy or sell
def bar(s, f, at): return R(candles(s, f).Close[pd.Timestamp(at, tz=TZ)])
for s, x in it.items():
    for k, g in (x.get('sig') or {}).items():
        if g['state'] in ('buy', 'sell') or (k in ('8h', 'tps') and g['state'] == 'hold'):
            g['state'] = 'wait'; [g.pop(q, None) for q in ('entry', 'since', 'since_ts', 'pnl', 'stop', 'eo')]
for s, z in (('PFE', -2.73), ('ZTS', -2.31), ('GD', -2.04)):
    px = bar(s, '4h', '2026-12-17 09:30'); a = '2026-12-17 09:30'; o = '2026-12-17T09:30:00-05:00'
    it[s]['sig'].update({'4hb': dict(state='buy', z=z, up=True, bar=a, px=px, near=False, entry=px, since=a, pnl=0.0, stop=R(px * .8), last=dict(ev='buy', at=a, px=px, z=z - .2, ts=o), tl=[], eo=1, n=5, win=60, avg=1.1, small=True, tz=TZ, bar_ts=o, since_ts=o)})
    it[s]['sig']['4h'] = dict(state='wait', z=z, up=True, bar=a, px=px, near=False, tl=[], tz=TZ, bar_ts=o)
px = it['EVRG']['px']; b1, b2 = '2026-12-16 13:30', '2026-12-16 15:30'
it['EVRG']['sig']['30mb'] = dict(state='sell', z=.82, up=False, bar=b2, px=px, near=False, last=dict(ev='sell', why='sell', buy_at=b1, entry=R(px * .99), at=b2, px=px, r=.8), tl=[], n=5, win=60, avg=.2, tz=TZ)
for k in ('4h', '4hb', '30mb'): [it['MRK']['sig'][k].pop(q, None) for q in ('entry', 'since', 'since_ts', 'pnl', 'stop', 'eo')]; it['MRK']['sig'][k]['state'] = 'wait'   # MRK has no other signal than being a Swing candidate
for s, a in (('NVDA', '2026-12-08 13:30'), ('DXCM', '2026-12-07 09:30')):   # two open trades of the 4-hour rule that the tests name
    en = bar(s, '4h', a); g = it[s]['sig']['4hb']; [g.pop(q, None) for q in ('last', 'pnl')]
    g.update(state='hold', entry=en, since=a, since_ts=a.replace(' ', 'T') + ':00-05:00', pnl=round(100 * (it[s]['px'] / en - 1), 2), stop=R(en * .8), eo=14, last=dict(ev='buy', at=a, px=en, z=-2.4), tl=[])
for s in ('NVDA', 'BTC'): [it[s]['tf'].pop(q, None) for q in ('10m', '2h', '3h')]   # one stock and one coin without the newest timeframes: the app must say so
put('elc', e)
# 2. WOLF Swing: the rule's own code reads the invented daily candles (last closed day: 16 Dec), so its candidate list is what the engine would write
def daily(s):
    d = candles(s, '1d').iloc[-900:]; d.index = pd.to_datetime([q.date() for q in d.index]); return d[d.index <= '2026-12-16']
uni = set(open(os.path.join(HERE, '..', '..', 'm4_symbols.txt')).read().split()); X = {}
for s in STOCKS:
    if s in uni and s in CAND: X[s] = M4.indicators(daily(s))
S = dict(open={}, closed=[], wk={}); days = sorted({d for x in X.values() for d in x.index})
for d in days[-260:-14]: M4.step(S, X, d, 'stocks', [], market=True, weak=False)
for c in S['closed']: c['past'] = c['sig_d'] < '2026-11-20'
S['open'] = {}
for t, sd, ed in (('PRU', '2026-12-08', '2026-12-09'), ('EVRG', '2026-12-14', '2026-12-15'), ('BBY', '2026-12-15', '2026-12-16'), ('SO', '2026-12-16', None)):
    x = daily(t); y = M4.indicators(x); q = R(x.Close[sd]); n = int((x.index > sd).sum()); e20 = R(y.e20[sd]); p = dict(kind='stocks', sig_d=sd, px=q, r2=R(y.r2[sd]), stop=R(q * .85))
    if e20 > q: p['tg'] = e20
    if ed: p.update(entry=R(x.Open[ed]), entry_d=ed, days=max(0, n - 1))
    S['open'][t] = p; S['wk'][f'stocks{M4.week(sd)}'] = S['wk'].get(f'stocks{M4.week(sd)}', 0) + 1
v = lambda x: dict(px=R(x.C.iloc[-1]), r2=round(float(x.r2.iloc[-1]), 1), fib=round(float(x.fib.iloc[-1]), 3), up=bool(x.e50.iloc[-1] > x.e200.iloc[-1] and x.C.iloc[-1] > x.e200.iloc[-1]), mh=R(x.mh.iloc[-1]), e20=R(x.e20.iloc[-1]))
sp = M4.indicators(daily('SPY'))
S.update(intense=dict(open=None, last='2026-11-20'), start='2026-12-08', at='2026-12-17T00:11:53Z', view={t: v(M4.indicators(daily(t))) for t in S['open']}, last_stocks='2026-12-16', last_coins='2026-12-16',
         cands=sorted([(round(float(x.r2.iloc[-1]), 1), t) for t, x in X.items() if bool(x.sig.iloc[-1])])[:20], mkt=dict(ok=bool(sp.C.iloc[-1] > sp.e200.iloc[-1]), spy=R(sp.C.iloc[-1]), e200=R(sp.e200.iloc[-1]), d='2026-12-16', half=True, avg_kind='EMA 200'))
put('m4', S)
# 3. the record of the short rules since 4 Dec: 90 finished signals, a third of them written twice (two versions of one rule), and the open 4-hour trades of elc.json
cl = []; op = {}
for i in range(90):
    r = rng('jr', i); s = STOCKS[int(r.integers(len(STOCKS)))]; d = int(r.integers(4, 9)); h = int(r.integers(10, 15)); px = R(it[s]['px'] * (1 + r.normal(0, .02))); ox = R(px * (1 + r.normal(-.004, .024))); w = round((ox / px - 1) * 100 - .2, 2); at = f'2026-12-{d:02d} {h}:30'
    for tf in (('30mb', '30m') if i % 3 == 0 else ('30mb',)):
        if not any(q['k'] == f'{s}|{tf}|{at}' for q in cl): cl.append(dict(k=f'{s}|{tf}|{at}', t=s, tf=tf, at=at, px=px, out=f'2026-12-{d + 2:02d} {h}:00', opx=ox, r=w, why='sell' if w > 0 else 'time'))
for s, x in it.items():
    for k in ('4hb', '4h'):
        g = (x.get('sig') or {}).get(k) or {}
        if g.get('state') == 'hold' and s not in COINS: op[f"{s}|{k}|{g['since']}"] = dict(t=s, tf=k, at=g['since'], px=g['entry'], stop=g['stop'], pnl=g['pnl'])
put('journal', dict(start='2026-12-04 12:06', open=op, closed=cl, at=AT))
# 4. the live signal file: the same states, two timeframes
put('live', dict(at='2026-12-17T21:01:39Z', sig={s: {k: {q: g[q] for q in g if q in ('state', 'z', 'up', 'bar', 'px', 'near', 'tl', 'last', 'n', 'win', 'avg')} for k, g in (it[s].get('sig') or {}).items() if k in ('30m', '4h')} for s in it if s not in COINS}))
# 5. WOLF Models: the numbers the app shows for each model, one open and one finished trade
M = dict(snap=('Index Snapback', '1–2 days', '~3 a year', 80, 1.1), flush=('Market Flush Rebound', '1–2 days', '~1.3 a week', 70, .39), plus=('Bounce Plus', '1–3 days', '~3 a week', 70, .41), dip=('Trend Dip Reversion', '4–5 days', '~5 a week', 66, .86),
         cbs=('BTC/ETH Snapback', 'up to 10 days', 'about once a month', 48, 1.27), etfr=('ETF RSI Pullback', '~3 days', '~2 a week', 73, .32), wash=('Momentum Washout 4H', '~4 days', 'in bursts', 58, .68))
def tr(s, st):
    p = dict(XLP=88.4, XLV=176.9)[s]; en = R(p * .995); o = dict(id=f'etfr|{s}|2026-12-15', m='etfr', sym=s, at='2026-12-15T20:39:00Z', day='2026-12-15', entry=en, status=st, stop=R(en * .92), tp=None, k=2, f={}, exit_txt='the bounce (usually ~3 days): WOLF sends SELL', sell_by='2026-12-29', px=p, px_at='2026-12-17T15:30')
    if st == 'closed': o.update(exit=p, why='rule', exit_at='2026-12-17T20:36:18Z', r=round(100 * (p / en - 1) - .15, 2))
    return o
tl = [tr('XLP', 'open'), tr('XLV', 'closed')]; sma = lambda s: float(np.mean(CAND[s]['1d']['ind']['c'][-200:]))
put('models', dict(at='2026-12-17T20:41:40Z', order=list(M), models={k: dict(name=a, tag='tested', hold=h, freq=f, win=w, aw=None, al=None, avg=g, worst=None) for k, (a, h, f, w, g) in M.items()}, trades=tl, sent=[x['id'] for x in tl], liq=STOCKS, cday='2026-12-17', since='2026-12-15',
    shield=dict(at=AT, idx={s: dict(px=it[s]['px'], day='2026-12-17', on=False, since='2026-11-20', sma200=R(sma(s)), back=R(sma(s) * 1.02), off=R(sma(s) * .98), vol=30, nvol=20, size=65) for s in ('SPY', 'QQQ', 'SMH')}, zones={}), trend=[], trend_rec=dict(n=0, win=None, avg=None, open=0, since='2026-12-17', test=dict(win=40, pf=1.47, hold='5–8 weeks', freq='~7 a week')),
    rec=dict(etfr=dict(n=1, w=1, sum=tl[1]['r'], target=0, stop=0, time=0, rule=1, win=100, avg=tl[1]['r'])), remind='2026-12-17', feed=[], note='Invented test data.'))
# 6. companies, news, inbox, focus list: invented words and numbers
SEC = ('Technology', 'Healthcare', 'Consumer Cyclical', 'Industrials', 'Energy', 'Financial Services'); names = get('names'); co = {}
for s in STOCKS:
    r = rng('co', s); g = [[f'{y}-{m:02d}-{int(r.integers(10, 28))}', R(q := r.uniform(.2, 3)), R(q * (1 + r.normal(.03, .08)))] for y, m in ((2026, 10), (2026, 7), (2026, 4), (2026, 1), (2025, 10), (2025, 7))]; names.setdefault(s, s + ' Test Company')
    co[s] = dict(next='2026-12-17' if s in ('NKE', 'MU') else f'2027-01-{int(r.integers(12, 30))}', eps=[[*q, round(100 * (q[2] / q[1] - 1), 1)] for q in g],
        own=dict(heldPercentInsiders=R(r.uniform(.001, .1)), heldPercentInstitutions=R(r.uniform(.4, .9)), recommendationKey='buy' if r.random() > .4 else 'hold', targetMeanPrice=R(it[s]['px'] * r.uniform(.95, 1.4)), numberOfAnalystOpinions=int(r.integers(8, 50)), revenueGrowth=R(r.normal(.06, .1)), earningsGrowth=R(r.normal(.08, .2)), fullTimeEmployees=int(r.integers(900, 90000)), longName=names[s], sector=SEC[int(r.integers(6))], industry='Test industry'),
        ins=dict(buys=1, sells=2, buyv=50000, sellv=371239, last=[dict(d='2026-09-10', who='Test Person', role='Director', ty='sell', sh=2559, v=96193, px=R(it[s]['px']))], n=3, miss=0))
names.update(ABEV='Ambev Test', GOOG='Alphabet Test'); put('names', names); put('company', dict(at='2026-12-17T05:23:30Z', co=co))
nw = lambda t, i, g=None: dict(t=t, s='Test News', at=f'2026-12-17 {18 - i}:{10 + i}', u=f'https://example.com/{zlib.crc32(t.encode())}', **(dict(g=g) if g else {}))
put('news', dict(at='2026-12-17T20:30:41Z', market=[nw(f'Test headline {i + 1} about the whole market', i, 'Market') for i in range(6)], sym={s: [nw(f'{names.get(s, s)}: test headline {i + 1}', i) for i in range(4)] for s in it if s not in FUNDS}))
al = lambda t, b, s, k, h, u='': dict(at=f'2026-12-17T{h}:00Z', title=t, body=b, sym=s, kind=k, lv=None, url='https://mandanamkl-eng.github.io/wolf/trade/' + u)
put('alerts', dict(at='2026-12-17T20:56:06Z', items=[al(f'📈 ADVANCED · 🟢 BUY {s} · 📈 Trend ⭐⭐', f"Buy {s} now ~{it[s]['px']}\nInvented test text.\nNot financial advice.", s, 'buy', f'18:3{i}', f'?buy={s}%7C4hb%7C2026-12-17%2009%3A30#{s}') for i, s in enumerate(('PFE', 'ZTS', 'GD'))] + [al(f'🚀 GAP RADAR · {s} +8.1% today', 'Invented test text.\nNot financial advice.', s, 'info', f'15:1{i}', '?radar=1') for i, s in enumerate(('HOOD', 'COIN', 'PLTR'))]))
put('focus', dict(at='2026-12-17T13:32:44Z', story='invented test text', items=[dict(t=s, sec='ai', sc=8.5, why='just moved above its 200-day average', more=['test headline'], k='x200', r5=2.5) for s in ('MU', 'NVDA', 'AMD')], br=[40, 100], cal=[], earn=[['MU', ''], ['NKE', '']], fed='2027-01-27', sec=[['crypto', 1.6], ['AI & chips', -2.5], ['software', -3.1], ['health', -4.8], ['space', 0.4], ['energy', -5.2], ['consumer', -6.0]]))
from collections import Counter
print('invented scene:', dict(Counter(f"{k} {g['state']}" for x in it.values() for k, g in (x.get('sig') or {}).items())), '| swing candidates', S['cands'], '| journal', len(cl), len(op), '| m4 rows', len(S['closed']), sum(not c['past'] for c in S['closed']))

# 7. the Invest page (root index.html): six names with invented figures in the page's own format
def inv(s, i):
    c = candles('C' if s == 'BURL' else s, '1d').iloc[-2500:]; f = 270 / it['C']['px'] if s == 'BURL' else 1; C = c.Close * f; H = c.High * f; L = c.Low * f; r = rng('inv', s); cr = s in COINS; p = R(C.iloc[-1]); D = lambda k: str(c.index[k].date()); ath = float(H.max()); n = len(c)
    w = c.resample('W', label='left').agg(dict(High='max', Low='min', Close='last', Volume='sum')).dropna().iloc[-156:]; yr = [int(y) for y in sorted(set(c.index.year))]
    lev = [R(p * k) for k in ((1.37, 1.09, .82) if cr else (1.04, .87, .7))]; dip = [R(p * k) for k in (1.01, .93, .86)]; hi20 = R(H.iloc[-20:].max()); val = None if cr else R(p * .8); sd = [R(p * 1.4), R(p * 1.9)]
    cone = {k: dict(p10=R(p * (1 - a)), p25=R(p * (1 - a / 2)), p50=R(p * (1 + a / 8)), p75=R(p * (1 + a / 1.6)), p90=R(p * (1 + a * 1.1)), up_prob=b) for k, a, b in (('1w', .06, 55.), ('1m', .1, 57.), ('3m', .16, 60.), ('6m', .22, 63.), ('12m', .3, 68.), ('2y', .4, 74.), ('3y', .48, 80.))}
    prof = dict(summary='Invented test company.', employees=1000 + i, hq='Test City', website='https://example.com', exchange='NYQ', officers=[dict(name='Test Person', title='CEO', age=55, pay=2.5)], short_pct_float=1.2, shares_short=87825, short_prev=80000, short_ratio=1.1, insiders_pct=.5, inst_pct=70., rec='buy', target_low=R(p * .8), target_high=R(p * 1.5), currency='USD', div_yield=1.1, payout=12., news=[], short_hist=[],
                research=dict(at='2026-12-17', sources=['Test source'], ceo=dict(name='Test Person', title='CEO', age=55, pay_musd=2.5), insiders=None))
    x = dict(t=s, sym=s + '-USD' if cr else s, name=names.get(s, s), at='2026-12-17T13:49:02Z', date='2026-12-17', px=p, mode='crypto' if cr else 'investable', verdict_code='crypto' if cr else 'exp', verdict='Test verdict', risk_codes=['noearn', 'worst'] if cr else [], quality=None if cr else 80, quality_grade=None if cr else 'A', quality_why=[] if cr else ['allprofit', 'highmargin'], warnings=['volatile'] if cr else [], crash_count=4, crash_every_years=2.5, crash_recover_days=171,
        chart=dict(weekly=[dict(d=str(a.date()), c=R(q.Close), hi=R(q.High), lo=R(q.Low), v=int(q.Volume)) for a, q in w.iterrows()], events=[], zones=[dict(lo=R(p * .9), hi=R(p * .94), vol_share=6.5, k='green'), dict(lo=R(p * 1.1), hi=R(p * 1.15), vol_share=6.1, k='red')], yearly_hi=[dict(y=y, p=R(H[c.index.year == y].max())) for y in yr[-5:]], yearly_lo=[dict(y=y, p=R(L[c.index.year == y].min())) for y in yr[-5:]]),
        trade=dict(hi20=hi20, hi1y=R(H.iloc[-252:].max()), from_hi20=R(100 * (p / hi20 - 1)), from_hi1y=R(100 * (p / H.iloc[-252:].max() - 1)), rsi2=R(M4.rsi(C, 2).iloc[-1]), atr=R(p * .02), atr_pct=2., ma50=R(C.iloc[-50:].mean()), ma200=R(C.iloc[-200:].mean()), ret1=R(100 * (C.iloc[-1] / C.iloc[-2] - 1)), ret5=R(100 * (C.iloc[-1] / C.iloc[-6] - 1)), vix=20.3, qqq_1d=.5, vol_ratio=1.1,
            step=dict(levels=dip, hit=[v >= p for v in dip], sell_pct=8, max_days=120, win=90, avg=5.5), swing=dict(ok=False, need_vix=20, need_rsi=5, buy=R(p * .98), sell=R(p * 1.02), max_days=5, win=72, avg=.3), panic=dict(ok=False, buy=p, sell=R(p * 1.15), max_days=30, win=78, avg=6.2), high_risk=cr, quick=dict(ok=False, buy=p, sell2=R(p * 1.02), sell3=R(p * 1.03), sell4=R(p * 1.04), stop=R(p * .9), max_days=10, from_hi20=-9., win=73.6, avg=.41, n=18937)),
        future=dict(similar=dict(n=400, dd=-9., p25=-5., p50=12., p75=30., up_prob=66.), cone=cone, **({} if cr else dict(value_path=dict(target=val, years_to_value=0)))),
        signals=dict(rule='crypto' if cr else 'popular', tgt=.05, stop=None if cr else .12, mx=15, buys=[], sells=[], open=None, n=0, win=None, avg=None, total=None, candles=[[D(k), *[R(q * f) for q in c.iloc[k][['Open', 'High', 'Low', 'Close']]], int(c.Volume.iloc[k])] for k in range(-260, 0)]),
        crypto=dict(ok=True, time_ok=True, days_since_ath=437, ma200w=R(p * 1.4)) if cr else None, value=val, value_range=None, value_how=[] if cr else ['Test model: 1'], tested=False, price_to_value=None if cr else 1.25, steps=lev, steps_hit=[v >= p for v in lev], rebased=False, money_per_step_usd=[150, 150, 200], position_pct_of_capital=5, sell=sd, sell_note='Test note', risk_score=30, risk_why=[],
        price=dict(ath=R(ath), ath_date=str(H.idxmax().date()), from_ath_pct=round(100 * (p / ath - 1)), hi_1y=R(H.iloc[-252:].max()), lo_2y=R(L.iloc[-504:].min()), ma_200w=R(C.iloc[-1000:].mean()), years_of_data=10., yearly=[dict(y=y, hi=R(H[c.index.year == y].max()), lo=R(L[c.index.year == y].min()), drop=-20) for y in yr], drop_median=-18.5, drop_worst=-37., crashes=[dict(peak=D(-900), trough=D(-800), depth=-31, days_down=100, recovered=D(-600), after_1y=60)], fib_1y=[R(p * k) for k in (.95, .9, .85)], fib_cycle=[R(p * k) for k in (.9, .8, .7)]),
        fundamentals={} if cr else dict(mcap=300., pe=22., fpe=19., eps=8., feps=9., gm=48., om=30., roe=30., rev_g=9., eps_g=11., cash=50., debt=40., fcf=30., de=40., beta=1.1, target=R(p * 1.1), n_analysts=30, sector='Technology', industry='Test industry', name=s, earnings='2027-01-28', big_holders=[], years_yahoo=None, years=[dict(y=str(y), rev=100. + y - 2016, ni=20., margin=20., fcf=18., roe=30., debt=40., shares=1000., eps=5.) for y in range(2016, 2027)], profit_years=11, n_years=11, dilution_pct=-5, source='Test'), profile=prof)
    return x
INV = ['BTC', 'ETH', 'SOL', 'DOGE', 'XRP', 'C', 'BURL', 'AAPL', 'MU']; full = {s: inv(s, i) for i, s in enumerate(INV)}; D2 = os.path.join(OUT, 'data'); json.dump(full, open(os.path.join(D2, 's00.json'), 'w'), separators=(',', ':'), allow_nan=False)
idx = json.load(open(os.path.join(D2, 'index.json')))
def row(s, i):
    x = full.get(s) or {}; p = x.get('px') or (it[s]['px'] if s in it else 50.); r = rng('row', s); return dict(t=s, name=names.get(s, s), px=p, chg=round(float(r.normal(0, 1.5)), 1), step1=(x.get('steps') or [R(p * .9)])[0], sell=R(p * 1.5), verdict='Test verdict', vc='crypto' if s in COINS else 'exp', mode='crypto' if s in COINS else 'investable', risk=30, q=None if s in COINS else 'B', hit=False, crypto=x.get('crypto'), date='2026-12-17', at='2026-12-17T13:45:10Z', qt=False, qp=False, pop=s in INV, rsi2=50., q100=65, pv=None, cok=False, sw=False, pn=False, fh20=-5., ma200=R(p * .95), fh1y=-15., r1=.5)
idx['items'] = {s: row(s, i) for i, s in enumerate(sorted(set(STOCKS) | COINS | set(INV) | {'ABEV', 'GOOG'}))}; idx['n'] = len(idx['items']); idx['shard'] = {s: 's00.json' for s in INV}
json.dump(idx, open(os.path.join(D2, 'index.json'), 'w'), separators=(',', ':'), allow_nan=False)
