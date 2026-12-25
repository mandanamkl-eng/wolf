# -*- coding: utf-8 -*-
"""Shared data rules for every file the engine writes (data-QA review, 19 Dec 2026).
One place for: timestamps (always ISO 8601 with a timezone), the US session clock, what kind of price a number is
(live / pre / post / official close), what kind of instrument a symbol is (stock, ETF, leveraged ETF, coin, index level that
cannot be traded) and honest rounding of forecast ranges. No model rule lives here."""
import datetime as dt, math
try:
    from zoneinfo import ZoneInfo
except Exception:   # pragma: no cover
    ZoneInfo = None

NY = 'America/New_York'
UTC = dt.timezone.utc

# ---------------------------------------------------------------- time
def _tz(name): return UTC if name in ('UTC', None) else ZoneInfo(name)

def iso_utc(t=None):
    """Now (or a datetime / unix seconds) as 2026-12-17T21:00:55Z."""
    if t is None: t = dt.datetime.now(UTC)
    elif isinstance(t, (int, float)): t = dt.datetime.fromtimestamp(t, UTC)
    elif t.tzinfo is None: t = t.replace(tzinfo=UTC)
    return t.astimezone(UTC).strftime('%Y-%m-%dT%H:%M:%SZ')

def iso_wall(s, tz=NY, at=None):
    """A wall-clock text the engine used to write ('2026-12-17 09:30', '2026-12-17T09:30' or just '2026-12-17') -> ISO 8601 with
    its UTC offset: '2026-12-17T09:30:00-05:00'. A bare date gets the time `at` ('16:00' = the US close) when given, else stays a date.
    Text that already carries a zone (Z or +hh:mm) is returned unchanged. Unreadable text -> None."""
    if not s: return None
    s = str(s).strip()
    if s.endswith('Z') or (len(s) > 19 and s[-6] in '+-' and s[-3] == ':'): return s
    try:
        if len(s) == 10:
            if not at: return s
            s = s + ' ' + at
        d = dt.datetime.fromisoformat(s.replace('T', ' ')[:19])
        return d.replace(tzinfo=_tz(tz)).isoformat(timespec='seconds').replace('+00:00', 'Z')
    except Exception:
        return None

def parse(s, tz='UTC'):
    """ISO text (with or without a zone; without = `tz`) -> aware datetime in UTC, or None."""
    try:
        d = dt.datetime.fromisoformat(str(s).strip().replace('Z', '+00:00').replace(' ', 'T'))
        if d.tzinfo is None: d = d.replace(tzinfo=_tz(tz))
        return d.astimezone(UTC)
    except Exception:
        return None

def ny(t=None):
    """Aware datetime in New York."""
    t = t or dt.datetime.now(UTC)
    if t.tzinfo is None: t = t.replace(tzinfo=UTC)
    return t.astimezone(_tz(NY))

# New York Stock Exchange: full-day holidays and 13:00 early closes, 2026 and 2027 (the same days as NYH / NYE in the app).
# readers, 25 Dec 2026: on a holiday the engine said 'reg' and the pages said "the market has not opened yet". Add the next year each December.
NY_HOLIDAYS = {'2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
               '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24'}
NY_EARLY = {'2026-11-27', '2026-12-24', '2027-11-26'}

def session(t=None):
    """US stock session from the New York clock: 'pre' 04:00-09:30, 'reg' 09:30-16:00, 'post' 16:00-20:00, else 'closed'.
    Weekends and exchange holidays (NY_HOLIDAYS) are closed; on an early-close day (NY_EARLY) the regular session ends at 13:00
    and the late session at 17:00."""
    e = ny(t); m = e.hour * 60 + e.minute; d = e.strftime('%Y-%m-%d')
    if e.weekday() >= 5 or d in NY_HOLIDAYS: return 'closed'
    close, late = (780, 1020) if d in NY_EARLY else (960, 1200)
    if 240 <= m < 570: return 'pre'
    if 570 <= m < close: return 'reg'
    if close <= m < late: return 'post'
    return 'closed'

def fed_oslo(day):
    """The Fed publishes its rate decision at 14:00 New York. In Oslo that is 20:00, except in the weeks when only one side has
    changed its clocks (19:00). The file said 20:00 for every meeting (information check, 25 Dec 2026)."""
    try:
        y, mo, d = (int(x) for x in str(day)[:10].split('-'))
        o = dt.datetime(y, mo, d, 14, 0, tzinfo=_tz(NY)).astimezone(_tz('Europe/Oslo'))
        return o.strftime('%H:%M') + ' Oslo'
    except Exception: return '14:00 New York'

OFFICIAL_AFTER = 16 * 60 + 5   # minutes after midnight, New York: from 16:05 the stored stock price is the official close

def price_kind(t=None):
    """What the stored price of a US stock / ETF is at time t: 'live' (regular session), 'pre' (pre-market trade),
    'close' (official closing price: from 16:05 New York until the next pre-market, weekends included)."""
    e = ny(t); m = e.hour * 60 + e.minute; s = session(t)
    if s == 'pre': return 'pre'
    if s == 'reg': return 'live'
    if s == 'post' and m < OFFICIAL_AFTER: return 'live'   # 16:00-16:05: the closing auction is not printed yet, still the last trade
    return 'close'

def last_close_time(day):
    """The moment of the official close of trading day 'YYYY-MM-DD' (16:00 New York) as ISO with offset."""
    return iso_wall(day, NY, '16:00')

# ---------------------------------------------------------------- instruments
# Index LEVELS and rates: numbers you can watch, never buy or sell. They must not appear as trades.
INDEX_LEVELS = {'VIX': 'CBOE Volatility Index (fear index)', 'US10Y': 'US 10-year Treasury yield', 'TNX': 'US 10-year Treasury yield', 'DXY': 'US Dollar Index',
                'GSPC': 'S&P 500 index', 'SPX': 'S&P 500 index', 'NDX': 'Nasdaq-100 index', 'IXIC': 'Nasdaq Composite index', 'DJI': 'Dow Jones Industrial Average', 'RUT': 'Russell 2000 index'}
FUTURES = {'OIL': 'Crude oil future (WTI, front month)', 'CL=F': 'Crude oil future (WTI, front month)'}
# ETF -> what it tracks. An ETF price is NOT the index level (SPY ~ 1/10 of the S&P 500, QQQ ~ 1/41 of the Nasdaq-100).
ETF_TRACKS = {'SPY': ('S&P 500', '^GSPC'), 'QQQ': ('Nasdaq-100', '^NDX'), 'DIA': ('Dow Jones 30', '^DJI'), 'IWM': ('Russell 2000', '^RUT'),
              'GLD': ('Gold', None), 'SLV': ('Silver', None), 'SMH': ('Semiconductor stocks', None), 'TLT': ('US Treasury bonds 20+ years', None),
              'XLK': ('Technology sector', None), 'XLF': ('Financial sector', None), 'XLE': ('Energy sector', None), 'XLV': ('Health-care sector', None),
              'XLI': ('Industrial sector', None), 'XLY': ('Consumer discretionary sector', None), 'XLP': ('Consumer staples sector', None), 'XLU': ('Utilities sector', None),
              'ARKK': ('ARK Innovation (active fund)', None), 'GDX': ('Gold miners', None), 'URA': ('Uranium stocks', None), 'EEM': ('Emerging-market stocks', None),
              'IBIT': ('Bitcoin (spot)', None), 'ETHA': ('Ether (spot)', None)}
CRYPTO_ETF = {'IBIT', 'ETHA', 'FBTC', 'GBTC', 'ARKB', 'BITO', 'ETHE'}
# leveraged / inverse funds: factor on the DAILY move of what they track (they reset every day, so over weeks they drift from factor x index)
LEVERAGED = {'TQQQ': (3, 'Nasdaq-100'), 'SQQQ': (-3, 'Nasdaq-100'), 'SOXL': (3, 'semiconductor stocks'), 'SOXS': (-3, 'semiconductor stocks'), 'UPRO': (3, 'S&P 500'), 'SPXL': (3, 'S&P 500'),
             'SPXS': (-3, 'S&P 500'), 'SPXU': (-3, 'S&P 500'), 'SSO': (2, 'S&P 500'), 'SDS': (-2, 'S&P 500'), 'SH': (-1, 'S&P 500'), 'QLD': (2, 'Nasdaq-100'), 'QID': (-2, 'Nasdaq-100'), 'PSQ': (-1, 'Nasdaq-100'),
             'TNA': (3, 'Russell 2000'), 'TZA': (-3, 'Russell 2000'), 'UDOW': (3, 'Dow 30'), 'SDOW': (-3, 'Dow 30'), 'TECL': (3, 'technology sector'), 'TECS': (-3, 'technology sector'),
             'FAS': (3, 'financial sector'), 'FAZ': (-3, 'financial sector'), 'LABU': (3, 'biotech stocks'), 'LABD': (-3, 'biotech stocks'), 'FNGU': (3, 'big tech stocks'), 'TMF': (3, 'long Treasury bonds'), 'TMV': (-3, 'long Treasury bonds'),
             'NVDL': (2, 'NVIDIA'), 'NVDX': (2, 'NVIDIA'), 'NVDU': (2, 'NVIDIA'), 'NVDD': (-1, 'NVIDIA'), 'TSLL': (2, 'Tesla'), 'TSLT': (2, 'Tesla'), 'TSLQ': (-2, 'Tesla'), 'TSLS': (-1, 'Tesla'),
             'MSTU': (2, 'Strategy (MSTR)'), 'MSTX': (2, 'Strategy (MSTR)'), 'MSTZ': (-2, 'Strategy (MSTR)'), 'CONL': (2, 'Coinbase'), 'BITX': (2, 'Bitcoin'), 'BITU': (2, 'Bitcoin'), 'BITI': (-1, 'Bitcoin'),
             'ETHU': (2, 'Ether'), 'ETHT': (2, 'Ether'), 'UVXY': (1.5, 'VIX futures'), 'UVIX': (2, 'VIX futures'), 'SVXY': (-0.5, 'VIX futures'), 'SVIX': (-1, 'VIX futures'),
             'NUGT': (2, 'gold miners'), 'DUST': (-2, 'gold miners'), 'UCO': (2, 'crude oil'), 'SCO': (-2, 'crude oil'), 'BOIL': (2, 'natural gas'), 'KOLD': (-2, 'natural gas'), 'YINN': (3, 'China stocks'), 'YANG': (-3, 'China stocks')}
ETFS = set(ETF_TRACKS) | set(LEVERAGED) | CRYPTO_ETF

RISK_TEXT = {
    'leveraged': 'Leveraged fund: it moves about {lev}x the daily move of {und}. It resets every day, so over weeks it can lose value even when {und} ends flat. Not made for holding long.',
    'inverse': 'Inverse fund: it rises when {und} falls (about {lev}x the daily move). It resets every day and loses value over time in a rising or choppy market.',
    'crypto': 'Coin: trades 24 hours, 7 days. Moves of 10% or more in a day are normal, also at night and at weekends. No exchange closing price, no circuit breaker.',
    'crypto_etf': 'Fund that holds a coin: it trades only in US market hours but the coin moves all night and weekend, so it often opens with a gap. A stop-loss does not protect inside a gap.',
    'index': 'Index level or rate: a number to watch. It cannot be bought or sold, so WOLF never records a trade on it.',
    'future': 'Futures price: shown for information. WOLF does not trade it.',
    'gap': 'A stop-loss does not protect against a gap: if the price opens below the stop, the sale happens at the open price.'}

def instrument(sym, yahoo=None):
    """Facts the app needs for warnings. sym = the app's symbol (BTC, NVDA, VIX), yahoo = the engine's symbol (BTC-USD, ^VIX).
    -> {type, tradable, lev, tracks, flags[], risk[]}; type is one of stock / etf / lev_etf / inv_etf / crypto_etf / crypto / index / future."""
    y = yahoo or sym; s = str(sym).upper().replace('^', '')
    o = dict(type='stock', tradable=True, hours='us', flags=[], risk=[])
    if str(y).endswith('-USD'):
        o.update(type='crypto', hours='24x7'); o['flags'] = ['crypto', 'h24']; o['risk'] = [RISK_TEXT['crypto']]
    elif str(y).startswith('^') or s in INDEX_LEVELS:
        o.update(type='index', tradable=False, name=INDEX_LEVELS.get(s)); o['flags'] = ['index', 'not_tradable']; o['risk'] = [RISK_TEXT['index']]
    elif s in FUTURES or '=F' in str(y):
        o.update(type='future', tradable=False, hours='23x5', name=FUTURES.get(s)); o['flags'] = ['future', 'not_tradable']; o['risk'] = [RISK_TEXT['future']]
    elif s in LEVERAGED:
        lev, und = LEVERAGED[s]; inv = lev < 0
        o.update(type='inv_etf' if inv else 'lev_etf', lev=lev, tracks=und); o['flags'] = ['etf', 'inverse' if inv else 'leveraged', 'daily_reset']
        o['risk'] = [RISK_TEXT['inverse' if inv else 'leveraged'].format(lev=f'{abs(lev):g}', und=und), RISK_TEXT['gap']]
    elif s in CRYPTO_ETF:
        o.update(type='crypto_etf', tracks=ETF_TRACKS.get(s, (None,))[0]); o['flags'] = ['etf', 'crypto_exposure', 'gap_risk']; o['risk'] = [RISK_TEXT['crypto_etf']]
    elif s in ETF_TRACKS:
        tr, ix = ETF_TRACKS[s]; o.update(type='etf', tracks=tr)
        if ix: o['index'] = ix.replace('^', ''); o['flags'] = ['etf', 'index_etf']
        else: o['flags'] = ['etf']
    return o

# ---------------------------------------------------------------- honest rounding
def nice_step(x):
    """Rounding step for a rough price: 1, 2 or 5 times a power of ten, about 1-2% of the price."""
    if not x or x <= 0 or not math.isfinite(x): return None
    raw = x * 0.015; p = 10 ** math.floor(math.log10(raw)); m = raw / p
    return (1 if m < 1.5 else 2 if m < 3.5 else 5 if m < 7.5 else 10) * p

def nice(x, step=None, mode='near'):
    """Round a rough price to its step (down / up / nearest), without float tails."""
    st = step or nice_step(x)
    if not st: return None
    q = x / st; q = math.floor(q + 1e-9) if mode == 'down' else math.ceil(q - 1e-9) if mode == 'up' else round(q)
    v = q * st; d = max(0, -int(math.floor(math.log10(st) + 1e-9)))
    return round(v, d) if d else int(round(v))

def rough_range(px, sigma, n):
    """A rough price window n candles ahead: px x exp(+/- sigma x sqrt(n)) (one normal move up or down), rounded OUTWARD to a
    round step. sigma = normal size of one candle (standard deviation of log moves). Returns None when it cannot be honest."""
    try:
        if not (px > 0 and sigma > 0 and n >= 1): return None
        w = sigma * math.sqrt(n); lo, hi = px * math.exp(-w), px * math.exp(w); st = nice_step(px)
        return dict(lo=nice(lo, st, 'down'), hi=nice(hi, st, 'up'), step=st, n=int(n))
    except Exception:
        return None
