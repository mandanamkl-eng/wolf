# -*- coding: utf-8 -*-
"""WOLF Trade live watcher: runs during US market hours inside one GitHub Actions job and checks the tested signals
the moment each 30m candle closes (4h signals at the 4h closes). Alert reaches the phone ~1-2 minutes after the close.
A signal can only be confirmed when the candle is finished, otherwise the yellow line could still change (repaint).
Usage: python live.py symbols.txt data_dir stop_utc_HH:MM"""
import sys, os, time, json, subprocess, datetime as dt
import pandas as pd, yfinance as yf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import elcaro as E
import pxsrc, retired, wolfdata as W
ALLS = [x.strip() for x in open(sys.argv[1]) if x.strip() and not x.startswith('#')]
syms = [x for x in ALLS if not x.endswith('-USD')]
DD = sys.argv[2]; stop_at = sys.argv[3] if len(sys.argv) > 3 else ''
ET = 'America/New_York'
def now_et(): return pd.Timestamp.now(tz=ET)
def dl(period, interval):
    d = yf.download(syms + ['SPY'], period=period, interval=interval, auto_adjust=True, group_by='ticker', threads=True, progress=False)
    return {s: d[s].dropna(how='all') for s in syms + ['SPY'] if s in d.columns.get_level_values(0)}
def zz(c): v = E.vol_of(c); return v / v.rolling(100).std(ddof=0)
def prices(ses='reg'):
    """Fresh prices for every symbol (stocks, indices, coins) -> px.json, every 5 minutes from the pre-market (04:00 New York) to the end of after-hours (20:00).
    ses = 'pre' | 'reg' | 'post'. rc = the last regular-session close, so the app can show the move in the pre / after market."""
    STK = [s for s in ALLS if not s.endswith('-USD')]
    try:   # stocks WOLF Swing holds right now (picked from 1,000 stocks, may be outside the app list): live price too
        m4o = json.load(open(os.path.join(DD, 'm4.json'))).get('open', {})
        STK += [t for t, p in m4o.items() if p.get('kind', 'stocks') == 'stocks' and t not in STK and '^' + t not in STK]
    except Exception: pass
    d = yf.download(STK, period='2d', interval='5m', auto_adjust=True, group_by='ticker', threads=True, progress=False, prepost=True)
    last = {}; rc5 = {}; coins = {}
    try:   # coins: one call to Binance for all prices
        import urllib.request
        bp = {r['symbol']: float(r['price']) for r in json.load(urllib.request.urlopen('https://data-api.binance.vision/api/v3/ticker/price', timeout=20))}
        for s in ALLS:
            if s.endswith('-USD') and s.replace('-USD', '') + 'USDT' in bp: coins[s.replace('-USD', '')] = bp[s.replace('-USD', '') + 'USDT']
    except Exception as ex: print('binance prices failed', ex, flush=True)
    for s in STK:
        try:
            c = d[s]['Close'].dropna()
            if len(c):
                last[s.replace('^', '')] = round(float(c.iloc[-1]), 6)
                if ses != 'reg':
                    ix = c.index.tz_convert('America/New_York'); m = ix.hour * 60 + ix.minute; r = c[(m >= 570) & (m < 960)]
                    if len(r): rc5[s.replace('^', '')] = round(float(r.iloc[-1]), 6)
        except Exception: pass
    # data-QA review 2 / 8 (19 Dec 2026): one official price. From 16:05 New York the stored stock price is the official close of the day
    # (daily candle), not the last 5-minute trade; px.json says which it is (kind) and when (asof). See pxsrc.py.
    off = pxsrc.read_off(DD)
    try:
        if pxsrc.need_official(off):
            e = now_et(); inc = W.price_kind() == 'close' and e.dayofweek < 5 and e.hour * 60 + e.minute >= W.OFFICIAL_AFTER
            dd = yf.download(STK, period='7d', interval='1d', auto_adjust=False, group_by='ticker', threads=True, progress=False)
            fr = {s: dd[s] for s in STK if s in dd.columns.get_level_values(0)}
            nb = pxsrc.official_block(pxsrc.from_daily(fr, e.strftime('%Y-%m-%d'), inc))
            if nb and len(nb['c']) > 20 and (not inc or nb['d'] == e.strftime('%Y-%m-%d')): off = nb
    except Exception as ex: print('official close failed', ex, flush=True)
    doc = pxsrc.doc(None, ses, last, coins, off, rc5)
    if len(doc['px']) > 20: json.dump(doc, open(os.path.join(DD, 'px.json'), 'w'), separators=(',', ':'))
    return len(doc['px'])
def git_push(msg):
    # owner, 17 Dec 2026: data is closed. It goes to the WOLF server (vault.py), not the public repo; git only while the server is old.
    import vault
    vault.save('trade', DD, msg)
def check(do4h):
    m30 = dl('60d', '30m'); out = {}
    try: out = json.load(open(os.path.join(DD, 'live.json')))['sig']
    except Exception: pass
    mk30 = zz(m30['SPY']['Close'].dropna())
    notrade = {s for s in syms if not W.instrument(s.replace('^', ''), s)['tradable']}   # VIX and other index levels: never a signal, never an alert (data-QA review 20)
    out = {k: v for k, v in out.items() if k not in {s.replace('^', '') for s in notrade}}
    for s in syms:
        if s in notrade or retired.blocked(s): continue
        df = m30.get(s)
        if df is None or len(df) < 200: continue
        r = E.sig(df['Close'], df['High'], df['Low'], '30min', buyz=-1.5, sellz=0.5, stop=0.10, mx=16, mkt=mk30, mz=-1.5, op=df['Open'])
        if r: out.setdefault(s.replace('^', ''), {})['30m'] = r
    if do4h:
        h1 = dl('700d', '1h'); f = lambda d: d.resample('4h', origin='start_day', offset='9h30min').agg(E.AG).dropna()
        mk4 = zz(f(h1['SPY'])['Close'])
        for s in syms:
            if s in notrade or retired.blocked(s): continue
            df = h1.get(s)
            if df is None or len(df) < 500: continue
            h4 = f(df); r = E.sig(h4['Close'], h4['High'], h4['Low'], '4h', buyz=-2.0, sellz=1.5, stop=0.20, mx=30, mkt=mk4, mz=-1.5, op=h4['Open'])
            if r: out.setdefault(s.replace('^', ''), {})['4h'] = r
    for k in out: retired.hush(k, out[k])   # a ticker that now belongs to another company (retired.json): no new signal, its past stays
    json.dump(dict(at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), sig=out), open(os.path.join(DD, 'live.json'), 'w'), separators=(',', ':'), allow_nan=False)
    # notify.py reads {"items": {T: {"sig": ...}}}
    json.dump(dict(items={k: dict(sig=v) for k, v in out.items()}), open('/tmp/live_items.json', 'w'))
    subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'notify.py'), '/tmp/live_items.json', os.path.join(DD, 'sent.json')])
    git_push('live signals ' + time.strftime('%H:%M'))

# ---------------------------------------------------------------------------------------------------------------
# Always-on loop. GitHub's own scheduler can be hours late, so this job keeps itself alive: it runs ~5h20m, then
# starts the next run itself (workflow_dispatch) and exits. Inside, the clock is exact:
#   market open : prices every 5 min; on each 30-minute candle close (+40s) signals + alerts, then a full refresh of all boxes
#   always      : full refresh at each 8h crypto close (00/08/16 UTC, +2 min) and at least every 3 hours; news hourly; company data once a day
ENG = os.path.dirname(os.path.abspath(__file__)); SYM = sys.argv[1]; T0 = time.time(); MAXS = 320 * 60
def run(cmd, env=None, to=900):
    try: return subprocess.run(cmd, env=dict(os.environ, **(env or {})), timeout=to).returncode
    except Exception as ex: print('run failed', cmd[:3], ex, flush=True); return 1
def full():
    t = time.time()
    # 26 Dec 2026: the refresh needs 591 to 604 s; at 600 it was cut off on whole days (21 Dec: 7 of 7), which left the table un-renewed
    if run([sys.executable, os.path.join(ENG, 'elcaro.py'), SYM, os.path.join(DD, 'elc.json')], to=780) == 0 and os.path.getsize(os.path.join(DD, 'elc.json')) > 1000:
        run([sys.executable, os.path.join(ENG, 'journal.py'), os.path.join(DD, 'elc.json'), os.path.join(DD, 'journal.json')])
        run([sys.executable, os.path.join(ENG, 'notify.py'), os.path.join(DD, 'elc.json'), os.path.join(DD, 'sent2.json')], env={'NTFY_TFS': '4hb,8h,tps'})
        # data-QA review 6: 'Check these first' was built once before the open and shown as 'today' all day. It now follows every refresh
        # (each 30-minute candle in market hours, and the refresh after the close), and carries its own build time and session.
        run([sys.executable, os.path.join(ENG, 'focus.py'), os.path.dirname(os.path.abspath(DD))], to=180)
    run([sys.executable, os.path.join(ENG, 'claims.py'), DD, ENG], to=60)   # one registry of every model claim (claims.json) + instrument risk flags
    git_push('trade update ' + time.strftime('%H:%M')); print('full refresh', round(time.time() - t), 's', flush=True)
def next_run():
    tok, repo = os.environ.get('GITHUB_TOKEN'), os.environ.get('GITHUB_REPOSITORY')
    if not tok or not repo: return
    import urllib.request
    try:
        rq = urllib.request.Request(f'https://api.github.com/repos/{repo}/actions/workflows/live.yml/dispatches', data=b'{"ref":"main"}', method='POST',
                                    headers={'Authorization': 'Bearer ' + tok, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json'})
        urllib.request.urlopen(rq, timeout=20); print('next run started', flush=True)
    except Exception as ex: print('could not start next run', ex, flush=True)
last5 = last30 = None; lastfull = 0; lastrad = 0; lastai = 0; last8 = None; lastnews = 0; lastco = ''; lastown = 0; lastm4s = lastm4c = ''; lastclose = ''; lastrare = ''; rtry = 0; lastlog = 0
try: lastco = json.load(open(os.path.join(DD, 'company.json')))['at'][:10]
except Exception: pass
first = True
while time.time() - T0 < MAXS:
    u = pd.Timestamp.now(tz='UTC'); e = now_et()
    o = e.normalize() + pd.Timedelta(hours=9, minutes=30); c = e.normalize() + pd.Timedelta(hours=16)
    mkt = e.dayofweek < 5 and o <= e <= c + pd.Timedelta(minutes=3)
    try:
        if mkt:
            b5 = (e - pd.Timedelta(seconds=40)).floor('5min'); b30 = (e - pd.Timedelta(seconds=40)).floor('30min')
            if b30 != last30 and b30 > o:
                do4h = first or b30.strftime('%H:%M') in ('13:30', '16:00'); t = time.time(); prices()
                check(do4h); print('signals', b30, '4h' if do4h else '', round(time.time() - t), 's', flush=True)
                last30 = b30; last5 = b5; full(); lastfull = time.time()
            elif b5 != last5:
                n = prices(); git_push('prices ' + time.strftime('%H:%M')); last5 = b5; print('prices', b5, n, flush=True)
        elif e.dayofweek < 5 and (e.normalize() + pd.Timedelta(hours=4) <= e < o or c < e <= e.normalize() + pd.Timedelta(hours=20, minutes=3)):   # pre-market and after-hours prices
            b5 = (e - pd.Timedelta(seconds=40)).floor('5min')
            if b5 != last5:
                sx = 'pre' if e < o else 'post'; n = prices(sx); git_push(sx + ' prices ' + time.strftime('%H:%M')); last5 = b5; print(sx, 'prices', b5, n, flush=True)
        if e.dayofweek < 5 and e.normalize() + pd.Timedelta(hours=4) <= e < e.normalize() + pd.Timedelta(hours=20) and time.time() - lastrad > 540:   # 🚀 Gap Radar: +8% jumps among ~1,000 stocks, every 10 min
            lastrad = lastai = time.time(); run([sys.executable, os.path.join(ENG, 'gapradar.py'), os.path.join(ENG, 'm4_symbols.txt') + ',' + SYM, DD], to=420); git_push('radar ' + time.strftime('%H:%M'))
        elif e.dayofweek < 5 and e.normalize() + pd.Timedelta(hours=4) <= e < e.normalize() + pd.Timedelta(hours=20) and time.time() - lastai > 240:   # between the full scans: the AI stocks only (a few seconds)
            lastai = time.time(); run([sys.executable, os.path.join(ENG, 'gapradar.py'), os.path.join(ENG, 'm4_symbols.txt') + ',' + SYM, DD, '--ai'], to=120); git_push('ai ' + time.strftime('%H:%M'))
        if e.dayofweek < 5 and e.hour * 60 + e.minute >= 16 * 60 + 10 and lastclose != e.strftime('%Y-%m-%d'):
            # after the close (16:10 New York): one full refresh on the finished day, so levels, the journal and 'Check these first' stand on the official close
            full(); lastfull = time.time(); lastclose = e.strftime('%Y-%m-%d'); first = False
        b8 = (u - pd.Timedelta(minutes=2)).floor('8h')
        if not mkt and (first or b8 != last8 or time.time() - lastfull > 3 * 3600):
            if not first or time.time() - lastfull > 600: full(); lastfull = time.time()
        last8 = b8
        if time.time() - lastnews > 3600:
            run([sys.executable, os.path.join(ENG, 'info.py'), 'news', SYM, DD], to=600); git_push('news ' + time.strftime('%H:%M')); lastnews = time.time()
        if not mkt and u.strftime('%Y-%m-%d') != lastco and u.hour >= 5:
            run([sys.executable, os.path.join(ENG, 'info.py'), 'company', SYM, DD], to=2400); git_push('company data'); lastco = u.strftime('%Y-%m-%d')
    except Exception as ex: print('loop error', ex, flush=True)
    try:   # WOLF M4: stocks after the US close (16:20 New York, weekdays), coins after the daily candle closes (00:10 UTC)
        if e.dayofweek < 5 and e.hour * 60 + e.minute >= 16 * 60 + 20 and lastm4s != e.strftime('%Y-%m-%d'):
            run([sys.executable, os.path.join(ENG, 'm4.py'), 'live', DD, 'stocks'], to=900); git_push('m4 stocks ' + time.strftime('%H:%M')); lastm4s = e.strftime('%Y-%m-%d')
        if u.hour * 60 + u.minute >= 10 and lastm4c != u.strftime('%Y-%m-%d'):
            run([sys.executable, os.path.join(ENG, 'm4.py'), 'live', DD, 'coins'], to=300); git_push('m4 coins ' + time.strftime('%H:%M')); lastm4c = u.strftime('%Y-%m-%d')
    except Exception as ex: print('m4 error', ex, flush=True)
    try:   # rare rules (owner 28 Dec 2026): once a weekday after the daily file is made (about 05:30 to 06:30 UTC), one message if a rule is met
        dk = u.strftime('%Y-%m-%d'); rf = os.path.join(DD, 'rare_sent.json')
        if u.dayofweek < 5 and u.hour >= 7 and lastrare != dk and time.time() - rtry > 1800:
            rtry = time.time()
            try: rs = json.load(open(rf)).get('at')
            except Exception: rs = None
            sys.path.insert(0, ENG); import vault, rarepush
            vault.fetch('root', '/tmp/rootdata', only=['index.json']); idx = json.load(open('/tmp/rootdata/index.json')); m = rarepush.message(idx)
            if str(idx.get('at'))[:10] == dk or u.hour >= 12: lastrare = dk
            if m and idx.get('at') != rs:
                from pushlib import webpush_all, log_alerts
                json.dump({'at': idx['at']}, open(rf, 'w')); log_alerts([m]); webpush_all([m]); git_push('rare rules'); lastrare = dk; print('rare rules', m['title'], flush=True)
    except Exception as ex: print('rare rules error', type(ex).__name__, ex, flush=True)
    try:   # weekly ding (Sunday 18:00 Oslo): "see how much you earned this week". The numbers live only on each phone; this just opens the result card.
        ow = pd.Timestamp.now(tz='Europe/Oslo'); wkid = ow.strftime('%G-%V'); wf = os.path.join(DD, 'weekly.json')
        if ow.dayofweek == 6 and ow.hour >= 18:
            try: lastw = json.load(open(wf)).get('w')
            except Exception: lastw = None
            if lastw != wkid:
                sys.path.insert(0, ENG); from pushlib import webpush_all, log_alerts
                wk = [dict(title='📊 Your WOLF week', body='Tap to see how much you earned this week.', url='https://mandanamkl-eng.github.io/wolf/trade/?week=1', kind='info')]; log_alerts(wk); webpush_all(wk)  # inbox only now
                json.dump({'w': wkid}, open(wf, 'w')); git_push('weekly ding')
    except Exception as ex: print('weekly error', ex, flush=True)
    try:
        if time.time() - lastown > 300:   # personal alerts for each phone's own trades (every 5 min, 24/7 for coins)
            run([sys.executable, os.path.join(ENG, 'owncheck.py'), DD], to=120); lastown = time.time()
    except Exception as ex: print('own error', ex, flush=True)
    try:   # owner 28 Dec 2026: every message saved with its price and what came after (sent-alerts.json); in market hours only in the quiet minutes, never at a candle close
        if time.time() - lastlog > 1500 and (not mkt or 12 <= pd.Timestamp.now(tz='UTC').minute % 30 <= 22):
            lastlog = time.time()
            if run([sys.executable, os.path.join(ENG, 'msglog.py'), DD], to=180) == 0: git_push('message record')
    except Exception as ex: print('message record error', ex, flush=True)
    first = False; time.sleep(15)
next_run(); print('done')
