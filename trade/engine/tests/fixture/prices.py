"""Invented prices for the test data: random walks with a fixed seed, last candle 17 Dec 2026 20:35 UTC, all timeframes cut from one path."""
import math, zlib
import numpy as np, pandas as pd
END = pd.Timestamp('2026-12-17T20:37:00Z')
PX = dict(NVDA=140, AMD=150, MU=800, AAPL=230, MSFT=430, GOOGL=180, AMZN=210, META=600, TSLA=350, AVGO=190, KO=62, PDD=110, SONY=95, DXCM=75, PLTR=70, COIN=280, MSTR=330, JPM=240, XOM=115, WMT=90, BA=170, LLY=800, NFLX=880, COST=940, EQNR=25, MOD=130, HOOD=40, SMCI=35, INTC=24, QCOM=160, CRM=330, UBER=65,
          SPY=700, QQQ=600, SMH=300, IWM=230, DIA=440, TQQQ=80, SOXL=30, IBIT=26, ETHA=11, GLD=250, XLK=230, TLT=90, VIX=20,
          BTC=46000.48, ETH=1500, SOL=58, XRP=.79, ADA=.13, DOGE=.047, LINK=11, BNB=520, AVAX=12, LTC=70)
PX = {**dict(ABBV=40, ABT=77, ACN=114, ADI=151, AFRM=188, AMAT=225, AMGN=262, ANET=299, ARM=76, ASML=113, AXP=150, BABA=187, BAC=224, BIDU=261, BKNG=298, BLK=75, BMY=112, BP=149, BSX=186, CCL=223, CEG=260, CL=297, CMCSA=74, CMG=111, COP=148, CVS=185, DAL=222, DDOG=259, DE=296, DELL=73, DHR=110, EA=147, EBAY=184, ENPH=221, EOG=258, FCX=295, FSLR=72, FTNT=109, GILD=146, GS=183, HAL=220, HON=257, HPE=294, INTU=71, ISRG=108, JNJ=145, KLAC=182, LMT=219, LOW=256, LRCX=293, LULU=70, MA=107, MARA=144, MDT=181, MELI=218, MRNA=255, MRVL=292, MS=69, NET=106, NEE=143, NOC=180, NOW=217,
          PFE=26, ZTS=120, GD=360, IRDM=48, NKE=60, INTC=35, MRK=95, BBY=90, EVRG=80, SO=92, PRU=117, T=25, WBD=28, SATS=70, MO=60, NEM=80, ORCL=190, CRM=250, ADBE=340, CSCO=75, QCOM=165, TXN=180, IBM=290, GE=300, CAT=560, HD=350, UNH=330, CVX=150, PEP=145, MCD=310, DIS=110, F=13, GM=80, SHOP=150, SNOW=210, CRWD=480, UBER=82,
          LYFT=19, EL=95, UPS=100, FDX=280, LIN=410, PATH=16, DASH=220, C=110, XLF=52, XLE=45, ARKK=78,
          HYPE=25, NEAR=1.6, UNI=5.4, TIA=.5, TAO=230, SUI=1.5, POL=.12, OP=.3, ARB=.2, APT=1.7, DOT=1.9), **PX}
# NYSE holidays inside the last 720 days: no stock candle on them (the app checks its calendar against the candles)
HOL = pd.DatetimeIndex('2024-12-25 2025-01-01 2025-01-09 2025-01-20 2025-02-17 2025-04-18 2025-05-26 2025-06-19 2025-07-04 2025-09-01 2025-11-27 2025-12-25 2026-01-01 2026-01-19 2026-02-16 2026-04-03 2026-05-25 2026-06-19 2026-07-03 2026-09-07 2026-11-26'.split())
COINS = set('BTC ETH SOL XRP ADA DOGE LINK BNB AVAX LTC HYPE NEAR UNI TIA TAO SUI POL OP ARB APT DOT'.split()); YF = {'VIX': '^VIX'}
STEP = {'5m': 5, '15m': 15, '30m': 30, '1h': 60, '2h': 120, '4h': 240, '8h': 480, '1d': 1440, '1w': 10080, '1wk': 10080, '1mo': 43200, '1M': 43200}
# The situations the tests need, written into the invented path: [(days back from the end, days, log return a day)].
FALL = [(8, 8, -.014)]; UP = [(90, 82, .0045)]
SHAPE = dict(BTC=[(160, 160, -.0035)], ETH=[(160, 160, -.004)], SPY=[(60, 60, -.0016), (1, 1, .021)], QQQ=[(60, 60, -.0018)], NVDA=[(200, 175, .0015), (25, 25, -.009)], PFE=[(200, 200, -.0011)], NKE=[(200, 200, -.001)], **{s: UP + FALL for s in 'MRK KO EVRG SO PRU T'.split()})
STOPPED = {'WBD': 60}   # this name has had no new candle for 60 days
_day = {}; _min = {}
def rng(*k): return np.random.default_rng(zlib.crc32('|'.join(map(str, k)).encode()))
def days(s):
    """Daily closes, backwards from the price above; every other candle of the symbol is cut from the same path, so all timeframes agree."""
    if s not in _day:
        n = 4200; idx = pd.date_range(end='2026-12-17', periods=n + 60, freq='D' if s in COINS else 'B'); idx = (idx if s in COINS else idx.difference(HOL))[-n:]; r = rng(s, 'd').normal(.0004, .03 if s in COINS else .018, n) + .006 * np.sin(np.arange(n) / rng(s, 'c').uniform(4, 9))
        for a, k, v in SHAPE.get(s, []): z = r[n - a:n - a + k]; r[n - a:n - a + k] = v + (z - z.mean()) * (.12 if s in ('MRK', 'KO', 'EVRG', 'SO', 'PRU', 'T') else .35 if s in ('SPY', 'QQQ', 'NVDA') else .6)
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
