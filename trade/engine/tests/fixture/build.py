"""Test data with INVENTED prices, made by the real engine code. Usage: python3 build.py <out folder>
The app's own data is closed (WOLF server only), so an automatic test on the public repo can not use it. This script feeds elcaro.py random-walk candles
(fixed seed, last candle 17 Dec 2026 20:35 UTC) instead of Yahoo / Binance: same file format, no real price, no network, no secret."""
import json, math, os, sys, types, urllib.parse, urllib.request, zlib
import numpy as np, pandas as pd
OUT = os.path.abspath(sys.argv[1]); ENG = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); T = os.path.join(OUT, 'trade', 'data'); os.makedirs(os.path.join(T, 'c'), exist_ok=True)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from prices import *
class Ticker:
    def __init__(self, s): self.s = s.replace('^', '').replace('-USD', '')
    def history(self, period=None, interval='1d', start=None, prepost=False, **k):
        x = candles(self.s, interval, prepost)
        if self.s in STOPPED: x = x[x.index < END - pd.Timedelta(days=STOPPED[self.s])]
        if start: x = x[x.index >= pd.Timestamp(start).tz_localize(x.index.tz)]
        elif period and period.endswith('d') and period[:-1].isdigit(): x = x[x.index >= END - pd.Timedelta(days=int(period[:-1]))]
        return x
yf = types.ModuleType('yfinance'); yf.Ticker = Ticker; sys.modules['yfinance'] = yf
def binance(u, timeout=None):
    import io
    q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(u if isinstance(u, str) else u.full_url).query)); x = candles(q['symbol'].replace('USDT', ''), q['interval']); t = x.index.as_unit('ms').asi8
    if q.get('endTime'): x = x[t <= int(q['endTime'])]; t = t[t <= int(q['endTime'])]
    x = x.iloc[-int(q['limit']):]; t = t[-len(x):] if len(x) else []
    return io.BytesIO(json.dumps([[int(a), *map(float, r)] for a, r in zip(t, x.values)]).encode())
urllib.request.urlopen = binance
sf = os.path.join(OUT, 'syms.txt'); open(sf, 'w').write('\n'.join(s + '-USD' if s in COINS else YF.get(s, s) for s in PX)); E = os.path.join(T, 'elc.json')
sys.path.insert(0, ENG); sys.argv = ['elcaro.py', sf, E]; 
# the engine's clock stands at the moment of the last invented candle, so the data are the same on every day the tests run
import time; NOW = END.timestamp(); _gm, _sf = time.gmtime, time.strftime; time.time = lambda: NOW; time.gmtime = lambda s=None: _gm(NOW if s is None else s); time.strftime = lambda f, t=None: _sf(f, _gm(NOW) if t is None else t)
def now(tz=None): return END.tz_convert(tz) if tz is not None else END.tz_localize(None)
SRC = os.path.join(ENG, 'elcaro.py'); exec(compile(open(SRC, encoding='utf-8').read().replace('pd.Timestamp.now(', '_NOW('), SRC, 'exec'), dict(__name__='__main__', __file__=SRC, _NOW=now))
def put(f, o, d=T): json.dump(o, open(os.path.join(d, f + '.json'), 'w'), separators=(',', ':'), allow_nan=False)
e = json.load(open(E)); e['at'] = '2026-12-17T20:37:13Z'; put('elc', e); it = e['items']; AT = '2026-12-17T20:41:00Z'
put('px', dict(at='2026-12-17T21:00:55Z', ses='reg', px={k: v['px'] for k, v in it.items()}, rc={})); put('live', dict(at=AT, sig={}))
put('names', dict(NVDA='NVIDIA Corporation', AMD='Advanced Micro Devices, Inc.', MU='Micron Technology, Inc.', AAPL='Apple Inc.', MSFT='Microsoft Corporation', TSLA='Tesla, Inc.', KO='Coca-Cola Company', BTC='Bitcoin', ETH='Ethereum', SOL='Solana'))
put('m4', dict(open={}, closed=[], wk={}, intense=dict(open=None), start='2026-12-08', mkt=dict(ok=True), at=AT)); put('models', dict(at=AT, order=[], models={})); put('journal', dict(start='2026-12-04 12:06', open={}, closed=[]))
put('alerts', dict(at=AT, items=[])); put('company', dict(at=AT, co={})); put('econ', dict(at=AT, ev=[dict(d='2026-12-23', n='GDP', tm='08:30')])); put('news', dict(at=AT, market=[], sym={}))
put('radar', dict(at=AT, ses='reg', n=0, items=[], px={}, sent=[])); put('radar_base', dict(day='2026-12-17', b={})); put('dip', dict(at=AT, trades=[], summary={})); put('weekly', dict(w='2026-50')); put('lab', dict(start='2026-12-14', sig=[]))
ch = lambda t: (it[t]['px'] / days(t).iloc[-2] - 1) * 100
card = lambda t: dict(t=t, n=t, px=it[t]['px'], ch=round(ch(t), 2), sp=[round(float(v), 4) for v in fine(t).iloc[-40:]], ref=round(float(days(t).iloc[-2]), 4))
# the market tiles: funds and coins from the candles, the four that have no candles here as a small invented path. 'ref' = the close before
def other(t, n, px, ch): return dict(t=t, n=n, px=px, ch=ch, sp=[round(px * (1 + ch / 100 * (i / 39 - 1)), 4) for i in range(40)], ref=round(px / (1 + ch / 100), 4))
NM = dict(SPY='S&P 500', QQQ='Nasdaq 100', DIA='Dow 30', IWM='Russell 2000', GLD='Gold', BTC='Bitcoin', ETH='Ethereum'); q = sorted(((ch(t), t) for t in it if t not in STOPPED and t in PX and t != 'VIX'))
put('movers', dict(at='2026-12-17T20:59:39Z', ses='reg', wx=dict(k='weak', ic='🌧', t='Weak and choppy', x='Test text.', up=False, vix=20.3, notes=[]), cards=[dict(card(t), n=NM[t]) for t in ('SPY', 'QQQ', 'DIA', 'IWM')] + [other('VIX', 'Fear index', it['VIX']['px'], -4.1), other('US10Y', '10-year yield', 4.971, 1.55), other('DXY', 'US dollar', 106.014, -.57), other('OIL', 'Oil', 80.56, 2.21)] + [dict(card(t), n=NM[t]) for t in ('GLD', 'BTC', 'ETH')],
    up=[dict(t=t, px=it[t]['px'], ch=round(c, 2)) for c, t in q[::-1][:8]], dn=[dict(t=t, px=it[t]['px'], ch=round(c, 2)) for c, t in q[:8]], ai=dict(k='up', sec=.8, br=55, n=12, worst=[['MOD', -3.1]], best=[['AMD', 3.2]]), lab=dict(start='2026-12-14', sig=[])))
D2 = os.path.join(OUT, 'data'); os.makedirs(D2, exist_ok=True); put('index', dict(at=AT, n=0, market=dict(vix=20.3, spy=it['SPY']['px'], spy_from_high=-8.8, spy_vs_200=-3.1, regime='fear', date='2026-12-17 15:04'), items={}), D2)
print('invented test data:', len(it), 'symbols in', OUT)
import subprocess; subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'scene.py'), OUT], check=True)
