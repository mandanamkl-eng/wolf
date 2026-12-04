# -*- coding: utf-8 -*-
"""WOLF Trade live watcher: runs during US market hours inside one GitHub Actions job and checks the tested signals
the moment each 30m candle closes (4h signals at the 4h closes). Alert reaches the phone ~1-2 minutes after the close.
A signal can only be confirmed when the candle is finished, otherwise the yellow line could still change (repaint).
Usage: python live.py symbols.txt data_dir stop_utc_HH:MM"""
import sys, os, time, json, subprocess, datetime as dt
import pandas as pd, yfinance as yf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import elcaro as E
ALLS = [x.strip() for x in open(sys.argv[1]) if x.strip() and not x.startswith('#')]
syms = [x for x in ALLS if not x.endswith('-USD')]
DD = sys.argv[2]; stop_at = sys.argv[3]
ET = 'America/New_York'
def now_et(): return pd.Timestamp.now(tz=ET)
def dl(period, interval):
    d = yf.download(syms + ['SPY'], period=period, interval=interval, auto_adjust=True, group_by='ticker', threads=True, progress=False)
    return {s: d[s].dropna(how='all') for s in syms + ['SPY'] if s in d.columns.get_level_values(0)}
def zz(c): v = E.vol_of(c); return v / v.rolling(100).std(ddof=0)
def prices():
    """Fresh prices for every symbol (stocks, indices, coins) -> px.json, every 5 minutes while the market is open."""
    d = yf.download(ALLS, period='1d', interval='5m', auto_adjust=True, group_by='ticker', threads=True, progress=False)
    px = {}
    for s in ALLS:
        try:
            c = d[s]['Close'].dropna()
            if len(c): px[{'SUI20947-USD': 'SUI'}.get(s, s.replace('-USD', '').replace('^', ''))] = round(float(c.iloc[-1]), 6)
        except Exception: pass
    if len(px) > 20: json.dump(dict(at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), px=px), open(os.path.join(DD, 'px.json'), 'w'), separators=(',', ':'))
    return len(px)
def git_push(msg):
    for f in ('live.json', 'sent.json', 'px.json'): subprocess.run(['git', 'add', os.path.join(DD, f)])
    if subprocess.run(['git', 'commit', '-qm', msg]).returncode: return
    for _ in range(4):
        if subprocess.run('git pull --rebase -q origin main && git push -q', shell=True).returncode == 0: return
        time.sleep(4)
def check(do4h):
    m30 = dl('60d', '30m'); out = {}
    try: out = json.load(open(os.path.join(DD, 'live.json')))['sig']
    except Exception: pass
    mk30 = zz(m30['SPY']['Close'].dropna())
    for s in syms:
        df = m30.get(s)
        if df is None or len(df) < 200: continue
        r = E.sig(df['Close'], df['High'], df['Low'], '30min', buyz=-1.5, sellz=0.5, stop=0.10, mx=16, mkt=mk30, mz=-1.5)
        if r: out.setdefault(s.replace('^', ''), {})['30m'] = r
    if do4h:
        h1 = dl('700d', '1h'); f = lambda d: d.resample('4h', origin='start_day', offset='9h30min').agg(E.AG).dropna()
        mk4 = zz(f(h1['SPY'])['Close'])
        for s in syms:
            df = h1.get(s)
            if df is None or len(df) < 500: continue
            h4 = f(df); r = E.sig(h4['Close'], h4['High'], h4['Low'], '4h', buyz=-2.0, sellz=1.5, stop=0.20, mx=30, mkt=mk4, mz=-1.5)
            if r: out.setdefault(s.replace('^', ''), {})['4h'] = r
    json.dump(dict(at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), sig=out), open(os.path.join(DD, 'live.json'), 'w'), separators=(',', ':'), allow_nan=False)
    # notify.py reads {"items": {T: {"sig": ...}}}
    json.dump(dict(items={k: dict(sig=v) for k, v in out.items()}), open('/tmp/live_items.json', 'w'))
    subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'notify.py'), '/tmp/live_items.json', os.path.join(DD, 'sent.json')])
    git_push('live signals ' + time.strftime('%H:%M'))
first = True
while True:
    n = pd.Timestamp.now(tz='UTC')
    if n.strftime('%H:%M') >= stop_at: break
    e = now_et()
    if e.dayofweek >= 5: break
    o = e.normalize() + pd.Timedelta(hours=9, minutes=30); c = e.normalize() + pd.Timedelta(hours=16)
    if e > c + pd.Timedelta(minutes=3): break
    if e < o:   # before the open: wait
        time.sleep(min(300, max(5, (o - e).total_seconds()))); continue
    # every 5 minutes: fresh prices. On each 30-minute candle close (+40s): signals.
    k5 = int((e - o) / pd.Timedelta(minutes=5)) + 1; nxt = o + pd.Timedelta(minutes=5 * k5) + pd.Timedelta(seconds=40)
    if first: nxt = e
    catch = first; time.sleep(max(0, (nxt - now_et()).total_seconds())); first = False
    t0 = time.time(); bar_end = now_et().floor('5min'); on30 = bar_end.minute % 30 == 0
    try: npx = prices()
    except Exception as ex: npx = 0; print('prices failed', ex, flush=True)
    if catch or on30:
        do4h = catch or bar_end.strftime('%H:%M') in ('13:30', '16:00')
        try: check(do4h); print('checked', bar_end, '4h' if do4h else '', round(time.time() - t0), 's', flush=True)
        except Exception as ex: print('check failed', ex, flush=True)
    else:
        git_push('prices ' + time.strftime('%H:%M')); print('prices', bar_end, npx, round(time.time() - t0), 's', flush=True)
print('done')
