# -*- coding: utf-8 -*-
"""WOLF Gap Radar: finds stocks that jump +8% or more on news (pre-market, market or after-hours) among ~1,000 stocks and alerts at once.
Tested (977 stocks, 2005-2026, hold up to 40 trading days, safety stop -20%, 0.2% costs):
  bought at the gap-day open (gap >= 8%)        : 3,024 trades, 52% win, +4.9% average (AI stocks +11.4%); every period positive
  bought at the gap-day close (gap >= 8%, 3x vol): 1,917 trades, 55% win, +5.8% average
  gap >= 15%                                     : about +7% to +10% average, but only about half win
  random buy, same hold                          : about +2.2%
Only about half of the gaps keep going, so the alert always carries the -20% safety stop. A move counts only when the last two
5-minute prices both show it (one odd print is ignored), the price is at least $5 and the stock normally trades at least $10M a day
(Yahoo gives no volume before and after the market, so liquidity comes from the normal day).
Usage: python gapradar.py <symbols file> <data dir> [--dry]"""
import sys, os, json, time
import numpy as np, pandas as pd

GMIN, BIG, PMIN, DVMIN, MAXPUSH = 0.08, 0.15, 5.0, 10e6, 5   # DVMIN: normal money traded per day (20-day average)
ET = 'America/New_York'

def session(now):
    """pre / reg / post / None (closed) from the New York clock."""
    m = now.hour * 60 + now.minute
    if now.dayofweek >= 5: return None
    if 240 <= m < 570: return 'pre'
    if 570 <= m < 960: return 'reg'
    if 960 <= m < 1200: return 'post'
    return None

def scan(bars, base, now, ses):
    """bars: {sym: 5-minute frame (with pre/post, New York time)}, base: {sym: {c: last regular close, d: its date, up: above EMA200}}.
    Returns the jumps found now: list of dicts, biggest first."""
    out = []
    today = now.strftime('%Y-%m-%d')
    for s, b in bars.items():
        try:
            c = b['Close'].dropna(); v = b['Volume'].reindex(c.index).fillna(0)
            if len(c) < 2: continue
            ix = c.index.tz_convert(ET) if c.index.tz is not None else c.index.tz_localize('UTC').tz_convert(ET)
            day = np.array([str(x)[:10] for x in ix]); mins = ix.hour * 60 + ix.minute
            reg_today = c[(day == today) & (mins >= 570) & (mins < 960)]
            bs = base.get(s)
            if ses == 'post' and len(reg_today): ref, rd = float(reg_today.iloc[-1]), today   # after-hours: against today's close
            elif bs: ref, rd = float(bs['c']), bs['d']                                          # pre-market and market: against the last close
            else: continue
            if not bs or not ref or rd > today: continue
            if ses in ('pre', 'reg') and bs['d'] >= today: continue   # base not refreshed yet
            last2 = c.iloc[-2:].values; dv = float(bs.get('dv', 0))
            g = min(last2) / ref - 1
            if g >= GMIN and last2[-1] >= PMIN and dv >= DVMIN and str(ix[-1])[:10] == today:
                out.append(dict(t=s.replace('^', ''), ref=round(ref, 4), rd=rd, px=round(float(last2[-1]), 4), g=round(100 * (last2[-1] / ref - 1), 1),
                                up=bool(bs.get('up')), ses=ses, dv=round(dv / 1e6, 1), at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())))
        except Exception as e: print('radar', s, e)
    return sorted(out, key=lambda x: -x['g'])

def message(j, news=None):
    big = j['g'] >= 100 * BIG; where = {'pre': 'pre-market', 'reg': 'today', 'post': 'after hours'}[j['ses']]
    stop = round(j['px'] * 0.8, 2)
    title = f"🚀 GAP RADAR · {j['t']} +{j['g']:g}% {where}{' · BIG' if big else ''}"
    tested = ('Big gaps (+15%) gained about +7% to +10% on average in 40 days, but only about half win.' if big
              else 'Gaps of +8% gained about +5% on average in 40 days (AI stocks about +11%), but only about half win.')
    body = (f"From {j['ref']:,.2f} (last close) to {j['px']:,.2f}. {'In an uptrend.' if j['up'] else 'Coming back from a fall (riskier).'} "
            f"Tested on 977 stocks 2005-2026: {tested} If you buy: small money, safety stop -20% (~{stop:,.2f}), sell after 40 trading days at the latest."
            + (f" News: {news}" if news else '') + ' Not advice.')
    return dict(title=title, body=body, url="https://mandanamkl-eng.github.io/wolf/trade/?radar=1", sym=j['t'], kind='info')

def load_base(syms, DD):
    """Last regular close and the EMA200 trend for every symbol, refreshed once per New York day."""
    f = os.path.join(DD, 'radar_base.json'); today = pd.Timestamp.now(tz=ET).strftime('%Y-%m-%d')
    try:
        B = json.load(open(f))
        if B.get('day') == today: return B['b']
    except Exception: pass
    import yfinance as yf
    b = {}
    for i in range(0, len(syms), 200):
        ch = syms[i:i + 200]
        d = yf.download(ch, period='1y', interval='1d', auto_adjust=True, group_by='ticker', threads=True, progress=False)
        for s in ch:
            try:
                c = d[s]['Close'].dropna()
                if len(c) < 60: continue
                ix = c.index if c.index.tz is None else c.index.tz_convert(ET)
                keep = [str(x)[:10] < today for x in ix]; c = c[keep]   # finished days only
                e = c.ewm(span=200, adjust=False).mean()
                v = d[s]['Volume'].reindex(c.index).fillna(0); dv = float((c * v).tail(20).mean())
                b[s] = dict(c=round(float(c.iloc[-1]), 4), d=str(c.index[-1])[:10], up=bool(len(c) >= 200 and c.iloc[-1] > e.iloc[-1]), dv=round(dv))
            except Exception: pass
    if len(b) > 100: json.dump(dict(day=today, b=b), open(f, 'w'), separators=(',', ':'))
    return b

def main():
    SYM, DD = sys.argv[1], sys.argv[2]; dry = '--dry' in sys.argv
    now = pd.Timestamp.now(tz=ET); ses = session(now)
    if not ses: print('radar: market closed'); return
    syms = []
    for f in SYM.split(','):   # several symbol files: the 1,000-stock WOLF list + the app list
        syms += [x.strip() for x in open(f) if x.strip() and not x.startswith('#')]
    syms = list(dict.fromkeys(syms))
    syms = [s for s in syms if '-P' not in s and not s.endswith('-USD')]
    base = load_base(syms, DD)
    import yfinance as yf
    bars = {}
    for i in range(0, len(syms), 200):
        ch = syms[i:i + 200]
        d = yf.download(ch, period='2d', interval='5m', auto_adjust=True, group_by='ticker', threads=True, progress=False, prepost=True)
        for s in ch:
            try: bars[s] = d[s].dropna(how='all')
            except Exception: pass
    J = scan(bars, base, now, ses)
    rf = os.path.join(DD, 'radar.json')
    try: R = json.load(open(rf))
    except Exception: R = {}
    sent = R.get('sent', []); items = R.get('items', [])
    try: news = json.load(open(os.path.join(DD, 'news.json'))).get('sym', {})
    except Exception: news = {}
    new = []
    for j in J:
        k = f"{j['t']}|{j['rd']}"   # one alert per jump: an after-hours jump is not sent again in the next pre-market
        if k in sent:
            for it in items:   # keep the price of a known jump fresh
                if it['k'] == k: it['px'] = j['px']; it['g'] = j['g']
            continue
        n = (news.get(j['t']) or [{}])[0].get('t'); j['k'] = k; j['news'] = n
        new.append(j); sent.append(k); items.append(j)
    cut = (now - pd.Timedelta(days=6)).strftime('%Y-%m-%d')
    items = [x for x in items if x['rd'] >= cut][-60:]
    px = {x['t']: x['px'] for x in items}
    json.dump(dict(at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), ses=ses, n=len(bars), items=items, px=px, sent=sent[-500:]), open(rf, 'w'), separators=(',', ':'))
    print('radar', ses, len(bars), 'stocks,', len(J), 'jumps,', len(new), 'new:', [(x['t'], x['g']) for x in new])
    if new and not dry:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from pushlib import webpush_all
        msgs = [message(j, j.get('news')) for j in new[:MAXPUSH]]
        if len(new) > MAXPUSH:
            msgs.append(dict(title=f'🚀 GAP RADAR · {len(new) - MAXPUSH} more jumps', body='Open the Gap Radar in the app to see all of them. Not advice.',
                             url="https://mandanamkl-eng.github.io/wolf/trade/?radar=1", kind='info'))
        webpush_all(msgs)

if __name__ == '__main__': main()
