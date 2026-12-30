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
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wolfdata as W, pxsrc

PHONE_GAP = 2 * 3600   # owner 28 Dec 2026: jumps reach the phone again, joined: at most one message in two hours (one per jump was too noisy, 18 Dec)
GMIN, BIG, PMIN, DVMIN, MAXPUSH = 0.08, 0.15, 5.0, 10e6, 5   # DVMIN: normal money traded per day (20-day average)
ET = 'America/New_York'

def session(now):
    """pre / reg / post / None (closed) from the New York clock."""
    try:
        import wolfdata as _W; s = _W.session(now.to_pydatetime())   # one clock for the whole engine: weekends, holidays and early closes (25 Dec 2026)
        return None if s == 'closed' else s
    except Exception: pass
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
            reg_prev = c[(day < today) & (mins >= 570) & (mins < 960)]
            if ses == 'post' and len(reg_today): ref, rd = float(reg_today.iloc[-1]), today   # after-hours: against today's close
            elif bs: ref, rd = float(bs['c']), bs['d']                                          # pre-market and market: against the last close
            else: continue
            if not bs or not ref or rd > today: continue
            if ses in ('pre', 'reg') and bs['d'] >= today: continue   # base not refreshed yet
            # 16 Dec 2026: Yahoo's daily data still ended on 14 Dec, so every move was measured against a 2-day-old close and the
            # CBRS +17% jump was taken for the 15 Dec jump already sent. If the 5-minute bars hold a newer finished day, use its close.
            if ses in ('pre', 'reg') and len(reg_prev):
                pd_ = str(reg_prev.index[-1].tz_convert(ET) if reg_prev.index.tz is not None else reg_prev.index[-1])[:10]
                if rd < pd_ < today: ref, rd = float(reg_prev.iloc[-1]), pd_
            last2 = c.iloc[-2:].values; dv = float(bs.get('dv', 0))
            g = min(last2) / ref - 1
            if g >= GMIN and last2[-1] >= PMIN and dv >= DVMIN and str(ix[-1])[:10] == today:
                out.append(dict(t=s.replace('^', ''), ref=round(ref, 4), rd=rd, px=round(float(last2[-1]), 4), g=round(100 * (last2[-1] / ref - 1), 1),
                                up=bool(bs.get('up')), ses=ses, dv=round(dv / 1e6, 1), at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())))
        except Exception as e: print('radar', s, e)
    return sorted(out, key=lambda x: -x['g'])

CARDS = [('SPY', 'S&P 500'), ('QQQ', 'Nasdaq 100'), ('DIA', 'Dow 30'), ('IWM', 'Russell 2000'), ('^VIX', 'Fear index'), ('^TNX', '10-year yield'),
         ('DX-Y.NYB', 'US dollar'), ('CL=F', 'Oil'), ('GLD', 'Gold'), ('BTC-USD', 'Bitcoin'), ('ETH-USD', 'Ethereum')]
# review 1358 item 2: exchange rates for the optional local-currency estimate in the app (units of local money per 1 US dollar, with time)
FX = {'NOK=X': ('NOK', False), 'EURUSD=X': ('EUR', True)}   # True = quote is USD per EUR, so the rate is 1 / price

def fx_rates(bars):
    out = {}
    for s, (code, inv) in FX.items():
        try:
            c = bars[s]['Close'].dropna()
            px = float(c.iloc[-1])
            if not px > 0: continue
            ts = c.index[-1]
            ts = ts.tz_convert('UTC') if ts.tzinfo is not None else ts.tz_localize('UTC')
            out[code] = dict(r=round(1 / px if inv else px, 4), at=ts.strftime('%Y-%m-%dT%H:%M:%SZ'))
        except Exception: pass
    return out
SHORT = {'^VIX': 'VIX', '^TNX': 'US10Y', 'DX-Y.NYB': 'DXY', 'CL=F': 'OIL'}
# data-QA review 2 / 8 (19 Dec 2026): a card named 'S&P 500' showed the price of the SPY fund (718), not the index (about 6,800).
# Each card now says what it is (inst) and, for the four index funds, also carries the REAL index level (ix).
INDEX_OF = {'SPY': ('^GSPC', 'S&P 500'), 'QQQ': ('^NDX', 'Nasdaq-100'), 'DIA': ('^DJI', 'Dow Jones 30'), 'IWM': ('^RUT', 'Russell 2000')}
IDX = [v[0] for v in INDEX_OF.values()]
CARD_INST = {'^VIX': 'index', '^TNX': 'index', 'DX-Y.NYB': 'index', 'CL=F': 'future', 'BTC-USD': 'crypto', 'ETH-USD': 'crypto'}
# Fed decision days (statement 14:00 New York), federalreserve.gov; 2027 dates are tentative
FOMC = set('''2026-01-28 2026-03-18 2026-04-29 2026-06-17 2026-07-29 2026-09-16 2026-10-28 2026-12-09
2027-01-27 2027-03-17 2027-04-28 2027-06-09 2027-07-28 2027-09-15 2027-10-27 2027-11-17'''.split())
# Market weather, tested on WOLF Swing buys 2005-2026 (977 stocks): result per trade by the state of the market on the signal day
WX = {'calm': ('☀️', 'Calm and rising', 'Normal days: WOLF buys work, but gains are small (67% won, about +0.6% per trade).'),
      'nervous': ('⛅', 'Rising, but nervous', 'Historically a good time for WOLF Swing buys: 74% won, about +1.1% per trade.'),
      'weak': ('🌧', 'Weak and choppy', 'The market is under its long-term trend and jumps often fade. WOLF Swing keeps buying its best signal, with half money (in weak markets 74% of them won).'),
      'fear': ('⛈', 'Fear', 'Historically the best weeks to buy carefully (77% won, about +1.5% per trade), but crashes like 2008 also start here: small money, always the stop.')}

def weather(base, cards, today, nxt):
    """State of the market (S&P 500 vs its 200-day trend + the fear index) and today's tested notes."""
    spy = base.get('SPY') or {}; vix = next((c['px'] for c in cards if c['t'] == 'VIX'), None)
    if vix is None or 'up' not in spy: return None
    k = ('nervous' if vix >= 20 else 'calm') if spy['up'] else ('fear' if vix >= 30 else 'weak')
    ic, title, txt = WX[k]; notes = []
    if today in FOMC: notes.append('🏦 Fed decision today at 14:00 New York. Tested 2005-2026: the Nasdaq rose on average +0.35% on decision days (58% up); the day after was slightly negative.')
    elif nxt in FOMC: notes.append('🏦 Fed decision tomorrow. Tested 2005-2026: the market has tended to drift up into the decision (Nasdaq +0.46% over the 2 days, 61% up).')
    p = spy.get('p')
    if p is not None and p <= -0.02: notes.append('📉 The S&P 500 fell 2% or more yesterday. Tested 2005-2026: the next day averaged +0.37% (a bounce).')
    if p is not None and p >= 0.02: notes.append('📈 The S&P 500 rose 2% or more yesterday. Tested 2005-2026: the next day averaged -0.31%. Do not chase.')
    return dict(k=k, ic=ic, t=title, x=txt, up=bool(spy['up']), vix=round(float(vix), 1), notes=notes)

def _spark(c, n=40):
    """At most n points of a price line, evenly picked, for the small charts."""
    v = [float(x) for x in c.values]
    if len(v) > n: v = [v[round(i * (len(v) - 1) / (n - 1))] for i in range(n)]
    return [round(x, 4) for x in v]

def movers(bars, base, now, k=8, off=None):
    """Market cards (index ETFs, gold, Bitcoin, Ethereum: price, change, today's line) and the top movers among the ~1,000 stocks
    (change against the last regular close, pre-market and after hours included; only stocks of $5+ that normally trade $10M a day).
    off = the official-close block of px.json (pxsrc). After 16:05 New York a fund / index card shows the OFFICIAL close and the change
    close to close; before that the last trade against yesterday's close. Every card says what its numbers are:
      inst 'etf' | 'index' | 'future' | 'crypto' · kind 'live' | 'pre' | 'post' | 'close' · ref_kind 'prev_close' | 'settle' | '24h' · asof (ISO)."""
    today = now.strftime('%Y-%m-%d'); cards = []; mv = []; pk = W.price_kind(now.tz_convert('UTC').to_pydatetime())
    offc = (off or {}).get('c') or {}; offp = (off or {}).get('pc') or {}; off_today = bool(off) and off.get('d') == today
    def asof(ix): return ix[-1].tz_convert('UTC').strftime('%Y-%m-%dT%H:%M:%SZ')
    for s, name in CARDS:
        b = bars.get(s)
        if b is None: continue
        try:
            c = b['Close'].dropna()
            if len(c) < 3: continue
            ix = c.index.tz_convert(ET) if c.index.tz is not None else c.index.tz_localize('UTC').tz_convert(ET)
            t = SHORT.get(s, s.replace('-USD', '')); px = float(c.iloc[-1]); card = dict(t=t, n=name, inst=CARD_INST.get(s, 'etf'), unit={'^VIX': 'pts', '^TNX': 'pct', 'DX-Y.NYB': 'pts'}.get(s, 'usd'), tz=ET, asof=asof(ix))
            if s.endswith('-USD'):   # coins trade around the clock: change over the last 24 hours
                t0 = ix[-1] - pd.Timedelta(hours=24); old = c[ix <= t0]; ref = float(old.iloc[-1]) if len(old) else float(c.iloc[0]); line = c[ix > t0]
                card.update(kind='live', ref_kind='24h')
            elif s == 'CL=F':        # oil: change against the last settlement (daily candle), the 24-hour change is kept as ch24
                t0 = ix[-1] - pd.Timedelta(hours=24); old = c[ix <= t0]; r24 = float(old.iloc[-1]) if len(old) else float(c.iloc[0]); line = c[ix > t0]
                bs = base.get(s); ref = float(bs['c']) if bs and bs.get('d', '9') < today else r24
                card.update(kind='live', ref_kind='settle' if ref != r24 else '24h', ch24=round(100 * (px / r24 - 1), 2))
                if ref != r24: card['ref_d'] = bs['d']
            else:
                bs = base.get(s); k_ = s.replace('^', '')
                line = c[[str(x)[:10] == today for x in ix]]
                if not len(line): line = c[[str(x)[:10] == str(ix[-1])[:10] for x in ix]]
                if pk == 'close' and off_today and k_ in offc and k_ in offp:   # official close, close to close
                    ref = float(offp[k_]); last = px; px = float(offc[k_]); card.update(kind='close', ref_kind='prev_close', ref_d=off.get('pd'), asof=off['ts'])
                    if abs(last / px - 1) > 1e-6 and card['inst'] == 'etf': card['ext'] = round(last, 4); card['ext_kind'] = 'post'
                else:
                    if not bs: continue
                    ref = float(bs['c']); m_ = ix[-1].hour * 60 + ix[-1].minute
                    card.update(kind='pre' if m_ < 570 else 'post' if m_ >= 960 and card['inst'] == 'etf' else 'live', ref_kind='prev_close', ref_d=bs.get('d'))
            card.update(px=round(px, 4), ch=round(100 * (px / ref - 1), 2), sp=_spark(line), ref=round(ref, 4))
            if s in INDEX_OF:   # the fund is not the index: say so, and give the real index level next to it
                isym, iname = INDEX_OF[s]; card.update(etf=s, tracks=iname, lbl=f'{s} fund (follows the {iname})')
                try:
                    ic = bars[isym]['Close'].dropna(); ib = base.get(isym); ip = float(ic.iloc[-1]); iix = ic.index.tz_convert(ET) if ic.index.tz is not None else ic.index.tz_localize('UTC').tz_convert(ET)
                    ik = isym.replace('^', ''); iref = float(offp[ik]) if (card['kind'] == 'close' and ik in offp) else (float(ib['c']) if ib else None)
                    if card['kind'] == 'close' and ik in offc: ip = float(offc[ik])
                    card['ix'] = dict(s=ik, n=iname, px=round(ip, 2), ch=round(100 * (ip / iref - 1), 2) if iref else None, kind='close' if card['kind'] == 'close' else 'live', asof=card['asof'] if card['kind'] == 'close' else asof(iix))
                except Exception: pass
            cards.append(card)
        except Exception as e: print('card', s, e)
    for s, b in bars.items():
        bs = base.get(s)
        if not bs or s.endswith('-USD') or s in dict(CARDS) or s in IDX: continue
        try:
            c = b['Close'].dropna()
            if not len(c): continue
            ix = c.index.tz_convert(ET) if c.index.tz is not None else c.index.tz_localize('UTC').tz_convert(ET)
            if str(ix[-1])[:10] != today or bs['d'] >= today: continue
            px = float(c.iloc[-1])
            if px < PMIN or float(bs.get('dv', 0)) < DVMIN: continue
            mv.append(dict(t=s.replace('^', ''), px=round(px, 4), ch=round(100 * (px / float(bs['c']) - 1), 2)))
        except Exception: pass
    mv.sort(key=lambda x: -x['ch'])
    nx = now.normalize() + pd.Timedelta(days=1)
    while nx.dayofweek >= 5: nx += pd.Timedelta(days=1)
    wx = weather(base, cards, today, nx.strftime('%Y-%m-%d'))
    return dict(wx=wx, cards=cards, up=[x for x in mv[:k] if x['ch'] > 0], dn=[x for x in mv[::-1][:k] if x['ch'] < 0])

# ---- AI panic meter -------------------------------------------------------------------------------------------------------------
# Tested on 47 AI / chip stocks, 2005-2026 (equal average of their day), next day measured on the chip fund SMH after 0.2% costs:
#   PANIC  : the AI stocks fall 7% or more on average in one day (24 days in 21 years) -> SMH next day +2.9%, up 79% of the time
#            (first half +4.3%, second half +1.6%); the stocks that fell most bounced most (+3.8% against +2.3%).
#   FIRST  : they fall 5-7% and there was no 4% drop in the 5 days before (27 days) -> SMH next day -1.3%, up only 26%: do not buy yet.
#   A 5-7% drop that follows another drop had no edge either way, so it gives no signal.
def ai_list():
    try: return open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ai_symbols.txt')).read().split()
    except Exception: return []

def ai_meter(bars, base, now, AIS):
    """How the AI stocks are doing today, against their last close: average move, share that fell 5%+, and the tested state."""
    today = now.strftime('%Y-%m-%d'); mv = []; hist = []
    for s in AIS:
        bs = base.get(s); b = bars.get(s)
        if not bs or b is None or bs['d'] >= today: continue
        try:
            c = b['Close'].dropna()
            if not len(c): continue
            ix = c.index.tz_convert(ET) if c.index.tz is not None else c.index.tz_localize('UTC').tz_convert(ET)
            if str(ix[-1])[:10] != today: continue
            mv.append((s, float(c.iloc[-1]) / float(bs['c']) - 1))
            if bs.get('h'): hist.append(bs['h'])
        except Exception: pass
    if len(mv) < 15: return None
    sec = float(np.mean([x[1] for x in mv])); br = float(np.mean([x[1] <= -0.05 for x in mv]))
    h = [float(np.mean([x[k] for x in hist if len(x) > k])) for k in range(5)] if hist else []   # the sector's last 5 days
    earlier = bool(h) and min(h) <= -0.04
    k = 'panic' if sec <= -0.07 else ('again' if earlier else 'first') if sec <= -0.05 else 'down' if sec <= -0.03 else 'up' if sec >= 0.03 else 'normal'
    mv.sort(key=lambda x: x[1])
    return dict(k=k, sec=round(100 * sec, 2), br=round(100 * br), n=len(mv), worst=[[t, round(100 * v, 1)] for t, v in mv[:5]], best=[[t, round(100 * v, 1)] for t, v in mv[-3:][::-1]])

def ai_message(a):
    if a['k'] == 'panic':
        return dict(title=f"🧲 AI stocks fell {abs(a['sec']):.1f}% today: a panic day", kind='info', info=1, ev=[['SMH', 1, 'ai-panic']], url='https://mandanamkl-eng.github.io/wolf/trade/',
                    body=(f"The AI and chip stocks are down {abs(a['sec']):.1f}% on average today ({a['br']}% of them fell 5% or more). Tested 2005-2026 (24 such days): "
                          "the chip fund SMH was up the next day 79% of the time, +2.9% on average; the stocks that fell most bounced most. "
                          f"Hardest hit now: {', '.join(t for t, _ in a['worst'][:4])}. In that test they were bought near the close and sold at the next close; 1 time in 5 they fell further. Information, not a buy signal. You decide."))
    if a['k'] == 'first':
        return dict(title=f"⚠️ AI stocks fell {abs(a['sec']):.1f}%: the next day was often down too", kind='info', info=1, ev=[['SMH', -1, 'ai-first-drop']], url='https://mandanamkl-eng.github.io/wolf/trade/',
                    body=(f"First big drop of the AI stocks this week ({a['sec']:+.1f}% on average). Tested 2005-2026 (27 such days): the chip fund SMH was up the next day only 26% of the time, "
                          "-1.3% on average. In the test the bounce came after a panic day (7% or more), not after the first drop. Information, not a signal. You decide."))
    return None

def message(j, news=None):
    big = j['g'] >= 100 * BIG; where = {'pre': 'pre-market', 'reg': 'today', 'post': 'after hours'}[j['ses']]
    stop = round(j['px'] * 0.8, 2)
    title = f"🚀 GAP RADAR · {'🤖 ' if j.get('ai') else ''}{j['t']} +{j['g']:g}% {where}{' · BIG' if big else ''}"
    # data-QA review 7 (19 Dec 2026): every number carries its test and its sample size; the bare "+11%" line is gone.
    tested = ('Jumps of +15% are a small part of the 3,024 tested jumps: they gained more on average (about +7% to +10% in 40 days), but only about half won.' if big
              else '3,024 past jumps of +8%: 52% closed in profit after 40 days, +4.9% on average (a random buy: about +2.2%). About half fell back.')
    if j.get('ai'): tested += ' AI and chip stocks alone: 317 past jumps, +11.4% on average, carried by a few very large winners.'
    body = (f"From {j['ref']:,.2f} (last close) to {j['px']:,.2f}. {'In an uptrend.' if j['up'] else 'Coming back from a fall (riskier).'} "
            f"Past-price test, 977 stocks 2005-2026, bought at the open of the jump day, costs in: {tested} Information, not a buy signal. If you buy: small money, safety stop -20% (~{stop:,.2f}), sell after 40 trading days at the latest."
            + (f" News: {news}" if news else '') + ' Not advice.')
    return dict(title=title, body=body, url="https://mandanamkl-eng.github.io/wolf/trade/?radar=1", sym=j['t'], kind='info')

def joined(js):
    """One phone message for all jumps since the last one: biggest first, AI names marked."""
    js = sorted(js, key=lambda j: -j['g']); one = lambda j: f"{j['t']}{' (AI)' if j.get('ai') else ''} +{j['g']:g}%"
    if len(js) == 1: title = f"🚀 {one(js[0])}: big jump"
    else: title = f"🚀 {len(js)} stocks jumped 8% or more"
    return dict(title=title, body=f"{', '.join(one(j) for j in js[:4])}{f' and {len(js) - 4} more' if len(js) > 4 else ''}.\nCompared with the last closing price, at the moment WOLF saw it. About half of such jumps fell back later. Information, not a buy signal. You decide.",
                url="https://mandanamkl-eng.github.io/wolf/trade/?radar=1", sym=js[0]['t'] if len(js) == 1 else None, kind='info', info=1, names=[j['t'] for j in js])

def load_base(syms, DD):
    """Last regular close and the EMA200 trend for every symbol, refreshed once per New York day."""
    f = os.path.join(DD, 'radar_base.json'); today = pd.Timestamp.now(tz=ET).strftime('%Y-%m-%d')
    try:
        B = json.load(open(f))
        if B.get('day') == today and 'p' in (B['b'].get('SPY') or {}) and any('h' in v for v in B['b'].values()): return B['b']
    except Exception: pass
    import yfinance as yf
    b = {}; AISET = set(ai_list())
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
                b[s] = dict(c=round(float(c.iloc[-1]), 4), d=str(c.index[-1])[:10], up=bool(len(c) >= 200 and c.iloc[-1] > e.iloc[-1]), dv=round(dv),
                            p=round(float(c.iloc[-1] / c.iloc[-2] - 1), 5))   # p = the last day's change (for the weather notes)
                if s in AISET: b[s]['h'] = [round(float(x), 4) for x in c.pct_change().tail(5).values[::-1]]   # AI stocks: the last 5 day changes, newest first
            except Exception: pass
    if len(b) > 100: json.dump(dict(day=today, b=b), open(f, 'w'), separators=(',', ':'))
    return b

def lab_step(DD, a, bars, base, now, ses, dry=False):
    """Live record of the AI panic meter: one alert a day in the last half hour of the market (when the day is nearly final), every signal
    written down with what SMH did until the next close. Nothing is ever removed, so the live results can be compared with the test."""
    f = os.path.join(DD, 'lab.json'); today = now.strftime('%Y-%m-%d')
    try: L = json.load(open(f))
    except Exception: L = dict(start=today, sig=[])
    ch = False; smh = base.get('SMH') or {}
    for g in L['sig']:   # fill the result once the next day has closed
        if g.get('r1') is None and smh.get('d', '') > g['d'] and g.get('smh'):
            g['r1'] = round(100 * (float(smh['c']) / g['smh'] - 1), 2); g['d1'] = smh['d']; ch = True
    late = ses == 'reg' and now.hour * 60 + now.minute >= 15 * 60 + 25
    if a and late and a['k'] in ('panic', 'first') and not any(g['d'] == today for g in L['sig']):
        px = None
        try: px = round(float(bars['SMH']['Close'].dropna().iloc[-1]), 4)
        except Exception: pass
        L['sig'].append(dict(d=today, k=a['k'], sec=a['sec'], br=a['br'], smh=px, worst=a['worst'][:5])); ch = True
        m = ai_message(a)
        if m and not dry:
            sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from pushlib import webpush_all, log_alerts
            log_alerts([m]); webpush_all([m])
        print('lab: AI signal', a['k'], a['sec'])
    if ch or not os.path.exists(f): json.dump(L, open(f, 'w'), separators=(',', ':'))
    return dict(start=L['start'], sig=L['sig'][-12:])

def main():
    SYM, DD = sys.argv[1], sys.argv[2]; dry = '--dry' in sys.argv
    now = pd.Timestamp.now(tz=ET); ses = session(now)
    if not ses: print('radar: market closed'); return
    syms = []
    for f in SYM.split(','):   # several symbol files: the 1,000-stock WOLF list + the app list
        syms += [x.strip() for x in open(f) if x.strip() and not x.startswith('#')]
    syms = list(dict.fromkeys(syms))
    import retired
    syms = [s for s in syms if '-P' not in s and not s.endswith('-USD') and not retired.blocked(s)]   # SATS now belongs to another company: no jump message
    syms += [s for s, _ in CARDS if s not in syms]   # market cards: index ETFs, gold, Bitcoin, Ethereum
    syms += [s for s in FX if s not in syms]
    syms += [s for s in IDX if s not in syms]   # real index levels for the four index-fund cards
    AIS = ai_list(); syms += [s for s in AIS + ['SMH'] if s not in syms]
    fast = '--ai' in sys.argv   # quick pass between the full scans: only the AI stocks and the market cards (a few seconds), so AI jumps are seen sooner
    if fast:
        try:
            B = json.load(open(os.path.join(DD, 'radar_base.json')))
            if B.get('day') != now.strftime('%Y-%m-%d'): print('radar --ai: waiting for the full scan of today'); return
            base = B['b']
        except Exception: print('radar --ai: no base yet'); return
        syms = [s for s in dict.fromkeys(AIS + ['SMH'] + [c for c, _ in CARDS]) if s in base or s.endswith('-USD') or s == 'CL=F'] + list(FX) + IDX
    else: base = load_base(syms, DD)
    import yfinance as yf
    bars = {}
    for i in range(0, len(syms), 200):
        ch = syms[i:i + 200]
        d = yf.download(ch, period='2d', interval='5m', auto_adjust=True, group_by='ticker', threads=True, progress=False, prepost=True)
        for s in ch:
            try: bars[s] = d[s].dropna(how='all')
            except Exception: pass
    J = scan({k: v for k, v in bars.items() if k not in dict(CARDS) and k not in FX and k not in IDX}, base, now, ses)   # index, fear index, yield, dollar, oil, coins: never radar alerts
    try:
        M = movers(bars, base, now, off=pxsrc.read_off(DD)); M.update(at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), ses=ses, kind=W.price_kind(), tz=ET)
        if fast:   # keep the top movers of the last full scan (they need all 1,000 stocks)
            try: old = json.load(open(os.path.join(DD, 'movers.json'))); M['up'] = old.get('up', []); M['dn'] = old.get('dn', [])
            except Exception: pass
        M['fx'] = fx_rates(bars)
        M['ai'] = ai_meter(bars, base, now, AIS); M['lab'] = lab_step(DD, M['ai'], bars, base, now, ses, dry)
        if len(M['cards']) >= 3: json.dump(M, open(os.path.join(DD, 'movers.json'), 'w'), separators=(',', ':'))
    except Exception as e: print('movers', e)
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
        n = (news.get(j['t']) or [{}])[0].get('t'); j['k'] = k; j['news'] = n; j['ai'] = j['t'] in AIS
        new.append(j); sent.append(k); items.append(j)
    cut = (now - pd.Timedelta(days=6)).strftime('%Y-%m-%d')
    items = [x for x in items if x['rd'] >= cut][-60:]
    px = {x['t']: x['px'] for x in items}
    wait = [x for x in R.get('wait', []) if time.time() - x.get('ts', 0) < 86400] + [dict(t=j['t'], g=j['g'], ai=j['ai'], ts=round(time.time())) for j in new]; pat = R.get('push_at', 0); go = None
    if wait and time.time() - pat >= PHONE_GAP and not dry: go, wait, pat = joined(wait), [], round(time.time())
    json.dump(dict(at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), ses=ses, n=R.get('n', len(bars)) if fast else len(bars), items=items, px=px, sent=sent[-500:], wait=wait, push_at=pat,
                   g_kind='move at the moment of the alert against the last close (not the move of the whole day)', claims='claims.json gap_radar'), open(rf, 'w'), separators=(',', ':'))
    print('radar', ses, len(bars), 'stocks,', len(J), 'jumps,', len(new), 'new:', [(x['t'], x['g']) for x in new])
    if new and not dry:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from pushlib import webpush_all, log_alerts
        msgs = [message(j, j.get('news')) for j in new[:MAXPUSH]]
        if len(new) > MAXPUSH:
            msgs.append(dict(title=f'🚀 GAP RADAR · {len(new) - MAXPUSH} more jumps', body='Open the Gap Radar in the app to see all of them. Not advice.',
                             url="https://mandanamkl-eng.github.io/wolf/trade/?radar=1", kind='info', ev=[[j['t'], 1 if j['g'] > 0 else -1, 'jump'] for j in new[MAXPUSH:]]))
        # owner, 15 Dec 2026: a jump is information, not a tested buy/sell signal, so it goes to the 📬 inbox only, no phone notification.
        log_alerts(msgs)
        rp = os.environ.get('RADAR_PUSH', '')
        if rp == '1': webpush_all(msgs)
        elif rp == 'ai':   # only the AI and chip jumps go to the phone (her AI focus); the rest stays in the inbox
            am = [message(j, j.get('news')) for j in new if j.get('ai')][:MAXPUSH]
            if am: webpush_all(am)
    if go and os.environ.get('RADAR_PUSH', '') not in ('1', 'ai'):
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from pushlib import webpush_all; webpush_all([go])   # the inbox already holds every jump by itself

if __name__ == '__main__': main()
