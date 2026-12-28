"""Loading and building the series. Raw files are only read, never changed."""
from pathlib import Path
import numpy as np, pandas as pd

RAW = Path(__import__('os').environ.get('RAW','raw'))   # price files are not in the repo
# Broken prints found by inspection (raw date stamps): one-day spikes that revert at once.
BROKEN = {'_990100-USD-STRD': ['2001-04-03', '2001-09-24'],
          'NOK_X': ['2019-01-01', '2020-01-01', '2020-03-20', '2021-01-01', '2021-12-27'],
          'EURNOK_X': ['2001-01-16', '2002-11-07']}
COINS = ['ADA', 'BCH', 'BTC', 'BTG', 'DASH', 'EOS', 'ETC', 'ETH', 'ICX', 'LSK', 'LTC', 'NEO',
         'QTUM', 'TRX', 'XEM', 'XLM', 'XMR', 'XRP']   # all with data on 2017-11-09 (XRB has none)
dropped = {}

def read(name, col='adj', clean=True):
    d = pd.read_csv(RAW / f'{name}.csv', parse_dates=['date'])
    if clean and name in BROKEN:
        bad = d.date.isin(pd.to_datetime(BROKEN[name]))
        dropped[name] = BROKEN[name]
        d = d[~bad]
    s = pd.Series(d[col].values, index=pd.DatetimeIndex(d.date))
    if not name.endswith('-USD') and (s.index.dayofweek >= 5).sum() > 100:
        # Yahoo stamps summer-time days one day early (MSCI: New York, FX: London)
        nxt = (s.index + pd.Timedelta(hours=36)).tz_localize('Europe/London' if name.endswith('_X') else 'America/New_York')
        summer = np.array([t.dst().total_seconds() > 0 for t in nxt])
        s.index = s.index + pd.to_timedelta(summer.astype(int), unit='D')
    return s[~s.index.duplicated(keep='last')].sort_index().dropna()

def coin(sym, clean=True):
    s = read(f'{sym}-USD', 'close', clean=False)
    if clean and sym in ('BTG', 'ICX'):
        med = pd.concat([s.shift(k) for k in range(-7, 8) if k], axis=1).median(axis=1)
        bad = ((s / med > 1.8) | (s / med < 1 / 1.8)) & (s.index >= ('2025-01-01' if sym == 'BTG' else '2026-10-01'))
        dropped[f'{sym}-USD'] = [str(x.date()) for x in s.index[bad]]
        s = s[~bad]
    return s

def yearfrac(idx):
    return np.r_[0, np.diff(idx.values).astype('timedelta64[D]').astype(float)] / 365.25

def total_return(price, div, fee):
    r = price.pct_change().fillna(0).values + (div - fee) * yearfrac(price.index)
    return pd.Series(100 * np.cumprod(1 + r), index=price.index)

def cash_index(idx, irx=True):
    """Growth of 1 unit of cash on the dates idx; rate known the day before, 0 before 1960."""
    if irx:
        r = read('_IRX', 'close')
        r = r.reindex(r.index.union(idx)).ffill().reindex(idx).fillna(0)
        rate = np.clip(r.values - 0.5, 0, None) / 100
    else:
        rate = np.zeros(len(idx))
    g = np.r_[1.0, 1 + rate[:-1] * yearfrac(idx)[1:]]
    return np.cumprod(g)

def on(series, idx):
    return series.reindex(series.index.union(idx)).ffill().reindex(idx)

def world(clean=True):
    return total_return(read('_990100-USD-STRD', 'close', clean), 0.02, 0.0025)

def us():
    return read('VFINX', 'adj')
