"""Test data with INVENTED prices, made by the real engine code. Usage: python3 build.py <out folder>
The app's own data is closed (WOLF server only), so an automatic test on the public repo can not use it. This script feeds elcaro.py random-walk candles
(fixed seed, last candle 17 Dec 2026 20:35 UTC) instead of Yahoo / Binance: same file format, no real price, no network, no secret."""
import json, math, os, runpy, sys, types, urllib.parse, urllib.request, zlib
import numpy as np, pandas as pd
OUT = os.path.abspath(sys.argv[1]); ENG = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); T = os.path.join(OUT, 'trade', 'data'); os.makedirs(os.path.join(T, 'c'), exist_ok=True)
END = pd.Timestamp('2026-12-17T20:37:00Z')
PX = dict(NVDA=140, AMD=150, MU=800, AAPL=230, MSFT=430, GOOGL=180, AMZN=210, META=600, TSLA=350, AVGO=190, KO=62, PDD=110, SONY=95, DXCM=75, PLTR=70, COIN=280, MSTR=330, JPM=240, XOM=115, WMT=90, BA=170, LLY=800, NFLX=880, COST=940, EQNR=25, MOD=130, HOOD=40, SMCI=35, INTC=24, QCOM=160, CRM=330, UBER=65,
          SPY=700, QQQ=600, SMH=300, IWM=230, DIA=440, TQQQ=80, SOXL=30, IBIT=26, ETHA=11, GLD=250, XLK=230, TLT=90, VIX=20,
          BTC=46000, ETH=1500, SOL=58, XRP=.79, ADA=.13, DOGE=.047, LINK=11, BNB=520, AVAX=12, LTC=70)
# NYSE holidays inside the last 720 days: no stock candle on them (the app checks its calendar against the candles)
HOL = pd.DatetimeIndex('2024-12-25 2025-01-01 2025-01-09 2025-01-20 2025-02-17 2025-04-18 2025-05-26 2025-06-19 2025-07-04 2025-09-01 2025-11-27 2025-12-25 2026-01-01 2026-01-19 2026-02-16 2026-04-03 2026-05-25 2026-06-19 2026-07-03 2026-09-07 2026-11-26'.split())
COINS = {'BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'DOGE', 'LINK', 'BNB', 'AVAX', 'LTC'}; YF = {'VIX': '^VIX'}
STEP = {'5m': 5, '15m': 15, '30m': 30, '1h': 60, '2h': 120, '4h': 240, '8h': 480, '1d': 1440, '1w': 10080, '1wk': 10080, '1mo': 43200, '1M': 43200}
_day = {}; _min = {}
def rng(*k): return np.random.default_rng(zlib.crc32('|'.join(map(str, k)).encode()))
def days(s):
    """Daily closes, backwards from the price above; every other candle of the symbol is cut from the same path, so all timeframes agree."""
    if s not in _day:
        n = 4200; idx = pd.date_range(end='2026-12-17', periods=n + 60, freq='D' if s in COINS else 'B'); idx = (idx if s in COINS else idx.difference(HOL))[-n:]; r = rng(s, 'd').normal(.0004, .03 if s in COINS else .018, n) + .006 * np.sin(np.arange(n) / rng(s, 'c').uniform(4, 9))
        c = np.exp(np.cumsum(r)); _day[s] = pd.Series(c / c[-1] * PX[s], idx)
    return _day[s]
def fine(s, ext=False):
    """5-minute path for the last 720 days (stocks: New York hours)."""
    k = (s, ext)
    if k not in _min:
        d = days(s); d = d[d.index >= END.tz_localize(None).normalize() - pd.Timedelta(days=720)]; prev = days(s).shift(1).reindex(d.index); I = []; V = []
        a, b = (0, 288) if s in COINS else (48, 240) if ext else (114, 192)
        for t, c in d.items():
            o, z = (0, 287) if s in COINS else (114, 191); w = rng(s, t.date()).normal(0, .0011, 288).cumsum(); g = np.clip((np.arange(288) - o) / (z - o), 0, 1); w -= w[o] + g * (w[z] - w[o]); w = w[a:b]; g = g[a:b]
            V.append(np.exp(math.log(prev[t]) + g * math.log(c / prev[t]) + w)); I.append(pd.date_range(t, periods=288, freq='5min')[a:b])
        x = pd.DatetimeIndex(np.concatenate([i.values for i in I])); x = x.tz_localize('UTC') if s in COINS else x.tz_localize('America/New_York', nonexistent='shift_forward', ambiguous=True)
        f = pd.Series(np.concatenate(V), x); _min[k] = f[~f.index.duplicated()][:END]
    return _min[k]
def frame(c):
    o = c.shift(1).fillna(c.iloc[0]); h = np.maximum(o, c) * 1.0006; l = np.minimum(o, c) * .9994
    return pd.DataFrame(dict(Open=o, High=h, Low=l, Close=c, Volume=1e5 + 1e4 * np.abs(np.sin(np.arange(len(c))))))
AG = dict(Open='first', High='max', Low='min', Close='last', Volume='sum')
def candles(s, iv, ext=False):
    m = STEP[iv]
    if m >= 1440:
        c = days(s).copy()
        c.iloc[-1] = fine(s).iloc[-1]
        x = frame(c); x['High'] *= 1.006; x['Low'] *= .994; x.index = x.index.tz_localize('UTC' if s in COINS else 'America/New_York')
        return x if m == 1440 else x.resample('W-MON' if m == 10080 else 'MS', label='left', closed='left').agg(AG).dropna()
    x = frame(fine(s, ext)); off = '0h' if s in COINS or ext else '9h30min'
    return x if m == 5 else x.resample(f'{m}min', origin='start_day', offset=off).agg(AG).dropna()
class Ticker:
    def __init__(self, s): self.s = s.replace('^', '').replace('-USD', '')
    def history(self, period=None, interval='1d', start=None, prepost=False, **k):
        x = candles(self.s, interval, prepost)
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
sys.path.insert(0, ENG); sys.argv = ['elcaro.py', sf, E]; runpy.run_path(os.path.join(ENG, 'elcaro.py'), run_name='__main__')
def put(f, o, d=T): json.dump(o, open(os.path.join(d, f + '.json'), 'w'), separators=(',', ':'), allow_nan=False)
e = json.load(open(E)); e['at'] = '2026-12-17T20:37:13Z'; put('elc', e); it = e['items']; AT = '2026-12-17T20:41:00Z'
put('px', dict(at='2026-12-17T21:00:55Z', ses='reg', px={k: v['px'] for k, v in it.items()}, rc={})); put('live', dict(at=AT, sig={}))
put('names', dict(NVDA='NVIDIA Corporation', AMD='Advanced Micro Devices, Inc.', MU='Micron Technology, Inc.', AAPL='Apple Inc.', MSFT='Microsoft Corporation', TSLA='Tesla, Inc.', KO='Coca-Cola Company', BTC='Bitcoin', ETH='Ethereum', SOL='Solana'))
put('m4', dict(open={}, closed=[], wk={}, intense=dict(open=None), start='2026-12-08', mkt=dict(ok=True), at=AT)); put('models', dict(at=AT, order=[], models={})); put('journal', dict(start='2026-12-04 12:06', open={}, closed=[]))
put('alerts', dict(at=AT, items=[])); put('company', dict(at=AT, co={})); put('econ', dict(at=AT, ev=[dict(d='2026-12-23', n='GDP', tm='08:30')])); put('news', dict(at=AT, market=[], sym={}))
put('radar', dict(at=AT, ses='reg', n=0, items=[], px={}, sent=[])); put('radar_base', dict(day='2026-12-17', b={})); put('dip', dict(at=AT, trades=[], summary={})); put('weekly', dict(w='2026-50')); put('lab', dict(start='2026-12-14', sig=[]))
ch = lambda t: (it[t]['px'] / days(t).iloc[-2] - 1) * 100
card = lambda t: dict(t=t, n=t, px=it[t]['px'], ch=round(ch(t), 2), sp=[round(float(v), 4) for v in fine(t).iloc[-40:]], ref=round(float(days(t).iloc[-2]), 4))
put('movers', dict(at=AT, ses='reg', wx=dict(k='weak', ic='🌧', t='Weak and choppy', x='Test text.', up=False, vix=20.3), cards=[card(t) for t in ('SPY', 'QQQ', 'BTC', 'ETH')], up=[], dn=[]))
D2 = os.path.join(OUT, 'data'); os.makedirs(D2, exist_ok=True); put('index', dict(at=AT, n=0, market=dict(vix=20.3, spy=it['SPY']['px'], spy_from_high=-8.8, spy_vs_200=-3.1, regime='fear', date='2026-12-17 15:04'), items={}), D2)
print('invented test data:', len(it), 'symbols in', OUT)
