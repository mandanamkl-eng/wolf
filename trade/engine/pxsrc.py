# -*- coding: utf-8 -*-
"""ONE official price per symbol (data-QA review 2 and 8, 19 Dec 2026).
Before: px.json kept the last 5-minute trade for ever (SPY 718.51 after the close, official close 719.14), the market cards kept the
20:59 price (718.35) and the app wrote 'live' at night. Now px.json says what each number is:

  kind  'live'  = last trade in the regular session (09:30-16:00 New York)
        'last'  = the market has closed and the official close is not in yet (16:00-16:05, or the daily candle is late): last regular trade
        'pre'   = last pre-market trade (04:00-09:30); the official price is still yesterday's close (off / rc)
        'close' = the OFFICIAL closing price of the day, from 16:05 New York until the next pre-market
  off   the last official close of every US stock / ETF / index: date, the 16:00 New York moment as ISO time, close, previous close
  ext   after-hours trades (16:00-20:00), kept apart from the official close, with ext_kind='post'
Coins trade round the clock: always 'live' (kinds.crypto).  Pure functions here; live.py and gapradar.py do the downloads."""
import os, json, datetime as dt
import wolfdata as W

SRC = 'Yahoo Finance daily candle (unadjusted close)'

def _r(v):
    """Yahoo sends 32-bit floats (719.1400146): a close of 1 or more is a whole number of 1/100 cent at most."""
    v = float(v); return round(v, 4) if abs(v) >= 1 else round(v, 8)

def from_daily(frames, today_ny, include_today):
    """frames: {yahoo symbol: daily frame with a Close column}. -> {d, pd, c{}, pc{}} using only finished days
    (today's row counts only when include_today, i.e. after the close). Keys lose the '^' like everywhere in the app."""
    c, pc, days, pdays = {}, {}, {}, {}
    for s, f in frames.items():
        try:
            x = f['Close'].dropna()
            idx = [str(i)[:10] for i in x.index]
            keep = [i for i, d in enumerate(idx) if d < today_ny or (include_today and d == today_ny)]
            if not keep: continue
            k = s.replace('^', ''); i = keep[-1]
            c[k] = _r(x.iloc[i]); days[k] = idx[i]
            if i >= 1: pc[k] = _r(x.iloc[i - 1]); pdays[k] = idx[i - 1]
        except Exception: pass
    if not c: return None
    d = max(days.values())   # the trading day most symbols closed on; a symbol with an older last row (halted, delisted) is left out
    c = {k: v for k, v in c.items() if days[k] == d}; pc = {k: v for k, v in pc.items() if k in c}
    return dict(d=d, pd=max((pdays[k] for k in pc), default=None), c=c, pc=pc)

def need_official(prev_off, now=None):
    """Is a fresh download of the official closes needed? Not while the cached block is final for the day we want."""
    e = W.ny(now); kind = W.price_kind(now); today = e.strftime('%Y-%m-%d')
    if kind == 'live': return False                      # regular session: yesterday's block is carried along
    o = prev_off or {}
    if kind == 'close' and e.weekday() < 5 and (e.hour * 60 + e.minute) >= W.OFFICIAL_AFTER:
        return not (o.get('d') == today and o.get('final'))
    if not (o.get('final') and o.get('d')): return True
    g = W.parse(o.get('got')); pw = e - dt.timedelta(days=1)
    while pw.weekday() >= 5: pw -= dt.timedelta(days=1)
    # pre-market / weekend: fine when the block covers the last weekday, or was already fetched today (the day after a holiday)
    return not (o['d'] >= pw.strftime('%Y-%m-%d') or (g is not None and W.ny(g).strftime('%Y-%m-%d') == today))

def official_block(daily, now=None):
    """daily = from_daily(...) result -> the 'off' block of px.json."""
    if not daily: return None
    e = W.ny(now); today = e.strftime('%Y-%m-%d'); m = e.hour * 60 + e.minute
    final = daily['d'] < today or m >= 16 * 60 + 15   # Yahoo prints the closing auction within a few minutes of 16:00
    return dict(d=daily['d'], ts=W.last_close_time(daily['d']), tz=W.NY, pd=daily.get('pd'), c=daily['c'], pc=daily['pc'], final=bool(final), got=W.iso_utc(now), src=SRC)

def doc(now, ses, last, coins, off=None, rc5=None):
    """Build px.json.  last = {sym: last trade of the 5-minute feed (with pre/after-market)}, coins = {sym: price},
    off = official block (or None), rc5 = {sym: last regular-session 5-minute close} (fallback for rc when off is missing)."""
    kind = W.price_kind(now); e = W.ny(now); today = e.strftime('%Y-%m-%d')
    px = dict(coins); px.update(last); rc = {}; ext = {}
    offc = (off or {}).get('c') or {}
    cur = bool(off) and bool(offc) and (off.get('d') == today or ses != 'post')   # after-hours: only today's official close counts; night / weekend: the last one
    if ses == 'post' and (kind == 'live' or not cur): kind = 'last'   # market closed, official close not printed yet: say so, never 'live' and never 'close'
    if kind == 'close':
        for s, v in last.items():
            if cur and s in offc:
                px[s] = offc[s]; rc[s] = offc[s]
                if ses == 'post' and v != offc[s]: ext[s] = v       # after-hours trade, kept apart
            elif rc5 and s in rc5:
                px[s] = rc5[s]; rc[s] = rc5[s]
                if ses == 'post' and v != rc5[s]: ext[s] = v
    elif kind == 'pre':
        for s in last:
            if s in offc: rc[s] = offc[s]
            elif rc5 and s in rc5: rc[s] = rc5[s]
    elif kind == 'last':   # after 16:00 without the official close yet -> the last regular-session trade, never an after-hours print
        for s_, v in last.items():
            if rc5 and s_ in rc5:
                px[s_] = rc5[s_]; rc[s_] = rc5[s_]
                if v != rc5[s_]: ext[s_] = v
    o = dict(at=W.iso_utc(now), ses=ses, kind=kind, kinds=dict(us=kind, crypto='live'), tz=W.NY, cur='USD', px=px, rc=rc)
    o['asof'] = dict(us=(off['ts'] if kind == 'close' else W.last_close_time(today) if kind == 'last' else W.iso_utc(now)), crypto=W.iso_utc(now))
    o['rc_src'] = 'official close' if (offc and kind in ('close', 'pre')) else ('last regular 5-minute trade' if rc else None)
    if ext: o['ext'] = ext; o['ext_kind'] = 'post'; o['ext_at'] = W.iso_utc(now)
    if off: o['off'] = off
    return o

def read_off(DD):
    try: return json.load(open(os.path.join(DD, 'px.json'))).get('off')
    except Exception: return None
