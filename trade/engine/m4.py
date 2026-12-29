# -*- coding: utf-8 -*-
"""WOLF M4 - MACD + RSI + Fibonacci + EMA, daily candles (tested 2004-2026 on 981 stocks, see 'WOLF M4 test results').
Names in the app: WOLF Swing (stocks), WOLF Crypto, INTENSE BUY.
BUY  : EMA50 > EMA200 and close > EMA200 (uptrend), Fibonacci pullback >= 38.2% of the last 60-day up-swing,
       MACD histogram < 0, RSI(2) < 10. The best signal of the day only (lowest RSI(2)), at most 3 new stock trades a week. Buy at the next open.
SELL : first close above EMA20, or 20 trading days -> sell at the next open.
Market (stocks): always on. While SPY is under its EMA200 the buy message says HALF money (tested 2006-2026 on 977 stocks, 3,141 trades,
       about 3 a week: 69% won, +0.68% a trade (both halves of the years positive); by market: calm 67% / +0.56%, nervous 72% / +1.29%,
       weak 74% / +0.61%, fear 72% / +0.48%; account with 10% a trade: +9.3% a year, worst fall -22% (paused under the trend: +8.5% / -21%)).
Coins: same rule on 15 big coins, only while BTC is above its EMA200 (max 1 per day).
INTENSE BUY: SPY >= 10% below its 1-year high, RSI14(SPY) < 30, VIX > 30 -> buy QQQ; sell when RSI14(SPY) > 60 in profit or after 60 days.
The same step() runs live (last candle) and in the replay test (every past day), so the live code is the tested code.
Usage: python m4.py live <data dir> stocks|coins      python m4.py replay <out.json>"""
import json, os, sys, time, math
import numpy as np, pandas as pd

COINS = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'ADA', 'DOGE', 'AVAX', 'LINK', 'LTC', 'DOT', 'TRX', 'BCH', 'XLM', 'NEAR']
MAXD = {'stocks': 1, 'coins': 1}   # WOLF Swing: the best signal of the day only
MAXW = {'stocks': 3}               # ... and at most 3 new stock trades a week
STOP = {'stocks': 0.15, 'coins': 0.25}   # safety stop below the signal-day close (tested: costs ~0.1% per trade on stocks, caps a normal loss)

def rsi(c, n):
    d = c.diff(); g = d.clip(lower=0).ewm(alpha=1 / n, adjust=False).mean(); l = (-d.clip(upper=0)).ewm(alpha=1 / n, adjust=False).mean()
    return 100 - 100 / (1 + g / l)

def indicators(df):
    """df: Open High Low Close for one symbol (daily). Returns a frame with everything the rule needs."""
    c = df.Close; o = pd.DataFrame(index=df.index)
    o['O'], o['H'], o['L'], o['C'] = df.Open, df.High, df.Low, c
    o['e20'] = c.ewm(span=20, adjust=False).mean(); o['e50'] = c.ewm(span=50, adjust=False).mean(); o['e200'] = c.ewm(span=200, adjust=False).mean()
    m = c.ewm(span=12, adjust=False).mean() - c.ewm(span=26, adjust=False).mean(); o['mh'] = m - m.ewm(span=9, adjust=False).mean()
    o['r2'] = rsi(c, 2); o['r14'] = rsi(c, 14)
    H, L = df.High.values, df.Low.values; n = len(df); sh = np.full(n, np.nan); sl = np.full(n, np.nan)
    if n > 60:
        from numpy.lib.stride_tricks import sliding_window_view as sw
        win = sw(H, 60); am = win.argmax(1); lw = sw(np.r_[np.full(60, np.inf), L], 61).min(1)
        for i in range(59, n):
            jh = i - 59 + am[i - 59]; sh[i] = H[jh]; sl[i] = lw[jh]
    o['sh'], o['sl'] = sh, sl
    o['fib'] = (o.sh - c) / (o.sh - o.sl)
    o['sig'] = (c > o.e200) & (o.e50 > o.e200) & (o.r2 < 10) & (o.fib >= 0.382) & (o.mh < 0)
    o['exit'] = c > o.e20
    o.loc[o.index[:250], 'sig'] = False   # EMA200 needs history
    return o

def week(d): return int((pd.Timestamp(d) - pd.Timestamp('2000-01-03')).days // 7)

# how a trade ended, the same four words in every WOLF file: 'stop' (safety stop, or the open under it), 'target' (fixed price target),
# 'time' (time limit), 'rule' (the model's own exit: here the first close above the EMA 20)
HOW = {'stop': 'stop', 'time': 'time', 'signal': 'rule'}

def restop(S, X, cost=0.002):
    """Data-QA review 1.3 (19 Dec 2026): the 'historical test trades' list (rows with past=true) was written by a replay WITHOUT the safety
    stop, so it showed INTC -38.3% and PBR -30.4% as 'time limit' while the rule and the app text say 'stop 15%'. This re-walks every such
    row on the daily candles with the rule's own stop (STOP[kind] under the signal-day close, checked on each day's low, from the entry day;
    if the day opens under the stop the sale is at the open): what really would have happened, gaps included.
    X = {symbol: daily frame with Open / High / Low / Close (or O/H/L/C)}. Rows without candles are left as they are and counted.
    Idempotent: a row that was checked carries rs=1. Returns (checked, changed, missing)."""
    n = ch = miss = 0
    for c in S.get('closed', []):
        c.setdefault('how', HOW.get(c.get('why'), 'rule'))
        if not c.get('past') or c.get('rs') or c.get('kind') not in STOP: continue
        x = X.get(c['t'])
        if x is None: miss += 1; continue
        col = (lambda a: x[a] if a in x else x[a[0]])
        O, L, Cl = col('Open'), col('Low'), col('Close'); ix = [str(pd.Timestamp(i).date()) for i in x.index]
        if c['sig_d'] not in ix or c['entry_d'] not in ix: miss += 1; continue
        st = round(float(Cl.iloc[ix.index(c['sig_d'])]) * (1 - STOP[c['kind']]), 6); i0 = ix.index(c['entry_d']); n += 1; c['rs'] = 1; c['stop'] = st
        for i in range(i0, len(ix)):
            if ix[i] >= c['exit_d']: break   # the recorded exit is a sale at that day's open: the stop cannot come first on that day
            if float(L.iloc[i]) <= st:
                px = min(float(O.iloc[i]), st)
                c.update(was=dict(exit_d=c['exit_d'], exit=c['exit'], r=c['r'], why=c['why']), exit_d=ix[i], exit=round(px, 6), r=round(100 * (px / c['entry'] - 1 - cost), 2), why='stop', how='stop', gap=bool(px < st * 0.9995))
                ch += 1; break
    S['restop'] = dict(v=1, checked=sum(1 for c in S.get('closed', []) if c.get('rs')), changed=sum(1 for c in S.get('closed', []) if c.get('was')), missing=miss,
                       note='Test rows re-walked with the safety stop of the rule (gaps fill at the open).')
    return n, ch, miss

def _manage(S, p, t, r, dk, kind, msgs, exit_now, maxd, pidk):
    """Fill the entry at the first open after the signal; safety stop (if any) is checked on every day's low; the rule exit is
    checked at every close and a sell fills at the next open."""
    def close(px, why):
        ret = px / p['entry'] - 1 - 0.002
        c = dict(t=t, kind=kind, sig_d=p['sig_d'], entry_d=p['entry_d'], entry=round(p['entry'], 6), exit_d=dk, exit=round(px, 6), r=round(100 * ret, 2), why=why, how=HOW.get(why, 'rule'))
        if why == 'stop': c['stop'] = p.get('stop'); c['gap'] = bool(p.get('stop') and px < p['stop'] * 0.9995)   # gap: the day opened under the stop, sold at the open
        S['closed'].append(c)
    if p.get('entry') is None:
        if dk <= p['sig_d']: return False
        p['entry'] = float(r.O); p['entry_d'] = dk; p['days'] = 0
    elif p.get('sell_d'):
        if dk <= p['sell_d']: return False
        close(float(r.O), p['why']); return True
    else: p['days'] += 1
    st = p.get('stop')
    if st and float(r.L) <= st:   # stop order at the broker: filled at the stop, or at the open if it gapped below
        px = min(float(r.O), st); close(px, 'stop')
        msgs.append(dict(kind='sell', t=t, src=kind, px=px, entry=p['entry'], why='stop', pid=f"{t}|{pidk}|{p['sig_d']}"))
        return True
    if exit_now or p['days'] >= maxd:
        p['sell_d'] = dk; p['why'] = 'signal' if exit_now else 'time'
        msgs.append(dict(kind='sell', t=t, src=kind, px=float(r.C), entry=p['entry'], why=p['why'], pid=f"{t}|{pidk}|{p['sig_d']}"))
    return False

def step(S, X, day, kind, msgs, market=None, weak=False):
    """One day after the close. S = state (dict), X = {sym: indicator frame}, day = date of the closed candle."""
    S.setdefault('open', {}); S.setdefault('closed', []); S.setdefault('wk', {})
    dk = str(pd.Timestamp(day).date()); mine = {t: p for t, p in S['open'].items() if p.get('kind', 'stocks') == kind}
    for t, p in mine.items():
        x = X.get(t)
        if x is None or day not in x.index: continue
        r = x.loc[day]
        if _manage(S, p, t, r, dk, kind, msgs, bool(r.exit), 20, 'm4'): del S['open'][t]
    w = kind + str(week(day)); room = MAXD[kind]   # max new trades per day (1 stock, 1 coin)
    if S['wk'].get(w, 0) >= MAXW.get(kind, 99): room = 0   # weekly limit reached
    if room > 0 and (market is None or market):
        c = []
        for t, x in X.items():
            if t in S['open'] or day not in x.index: continue
            r = x.loc[day]
            if bool(r.sig): c.append((float(r.r2), t, float(r.C), float(r.e20)))
        for r2, t, px, e20 in sorted(c)[:room]:
            stp = round(px * (1 - STOP[kind]), 6); tg = round(e20, 6) if e20 == e20 and e20 > px else None   # target = the EMA 20 line: the sell rule is a close above it
            S['open'][t] = dict(kind=kind, sig_d=dk, px=px, r2=round(r2, 2), stop=stp, tg=tg); S['wk'][w] = S['wk'].get(w, 0) + 1
            if weak: S['open'][t]['half'] = True   # weak market: half money
            msgs.append(dict(kind='buy', t=t, src=kind, px=px, stop=stp, tg=tg, half=bool(weak), pid=f"{t}|m4|{dk}"))
    return S

def intense(S, spy, qqq, vix, day, msgs):
    """Market-crash rule on SPY/VIX, trade in QQQ (signal on SPY, sell when SPY RSI14 > 60 with QQQ in profit, or 60 days)."""
    I = S.setdefault('intense', {}); dk = str(pd.Timestamp(day).date())
    if day not in spy.index or day not in qqq.index: return
    r = spy.loc[day]; q = qqq.loc[day]
    p = I.get('open')
    if p:
        recovered = p.get('entry') is not None and bool(r.r14 > 60 and q.C > p['entry'])
        if _manage(S, p, 'QQQ', q, dk, 'intense', msgs, recovered, 60, 'm4x'): I['open'] = None
        return
    dd = r.C / spy.C.loc[:day].tail(252).max() - 1; vx = vix.C.get(day, np.nan)
    if dd <= -0.10 and r.r14 < 30 and vx > 30:
        if I.get('last') and (pd.Timestamp(day) - pd.Timestamp(I['last'])).days < 21: return   # one signal per crash wave
        I['open'] = dict(sig_d=dk, px=float(q.C)); I['last'] = dk
        msgs.append(dict(kind='buy', t='QQQ', src='intense', px=float(q.C), dd=round(100 * dd, 1), vix=round(float(vx), 1), pid=f"QQQ|m4x|{dk}"))

# ---------------- messages ----------------
def N(a): return f'{a:,.2f}' if a >= 1 else f'{a:.4g}'
def text(m):
    a, b = _text(m); return ('🌱 SIMPLE · ' + a, b)   # WOLF Swing / Crypto / INTENSE are the Simple-level systems
def _last(m, n):
    """The day of the latest sale, n market days after the signal day (the alert's own date; 28 Dec 2026: the text used 29 and 85 calendar days,
    which is 1 to 6 days too early). The rule buys on market day 1, holds 20 (crash rule 60) and sells at the next open."""
    import datetime as _d
    from wolfdata import NY_HOLIDAYS as H
    try: d = _d.date.fromisoformat(m['pid'].split('|')[2])
    except Exception: d = _d.datetime.now(_d.timezone.utc).date()
    while n:
        d += _d.timedelta(days=1)
        if d.weekday() < 5 and d.isoformat() not in H: n -= 1
    return d.strftime('%a %d %b')
def _by(days):
    import datetime as _d
    return (_d.datetime.now(_d.timezone.utc) + _d.timedelta(days=days)).strftime('%a %d %b')
def _pc(a, b): return f"{100 * (a / b - 1):+.1f}%"
# owner, 15 Dec 2026: two alerts per trade. BUY = price, stop-loss, take profit, amount, tested win %, how long; then one SELL at the exit.
# Every number is the rule's own (tested values from the docstring above, stop/target from step()); nothing new is invented here.
# The "💰 Amount" line is replaced on the phone by the person's own amount (sw.js, from the budget saved in the app), never sent to the server.
AMT = '💰 Amount: about 10% of your trading money'
def _reg(t=None):
    from wolfdata import session
    return session(t) == 'reg'   # the US market is open at this moment
def _text(m):
    t = m['t']; g = lambda: 100 * (m['px'] / m['entry'] - 1); res = lambda: f"Result about {g() - 2:+.1f}% after 2% costs (as on eToro), {g() - 0.2:+.1f}% with 0.2% costs" if m['src'] == 'coins' else f"Result about {g() - 0.2:+.1f}% after 0.2% costs"   # the same number as the record (0.2% costs taken off)
    if m['src'] == 'intense':
        if m['kind'] == 'buy':
            return (f"👀 Take a look: QQQ · 🔥 INTENSE",   # coordinator's choice for the owner, 25 Dec 2026: the app only watches this rule (10 trades), so the phone does not say BUY
                    f"QQQ reached this rule's buy point, ~{N(m['px'])}. A look, not a buy call. You decide.\n"
                    f"The US market has crashed: the S&P 500 is {abs(m['dd'])}% below its high and the market's fear index (VIX) is {m['vix']}. This rule has too few past trades for a buy call. If you still buy: WOLF's own test buys when the US market opens next.\n"
                    f"🛑 No safety stop: it can fall further first, so keep the amount small\n🎯 When to sell: when the market has recovered (about {N(m['px'] * 1.08)} on average in the test, +8%). WOLF sends a SELL alert if you told the app that you bought\n"
                    f"{AMT}\n📊 Tested on old prices since 2004: 9 of 10 ended in profit, but that is only 10 crashes (too few to count on)\n⏱ Usually 1 to 3 months. WOLF's own test closes it on {_last(m, 62)} at the latest\nNever with borrowed money.")
        return (f"🔴 SELL QQQ · INTENSE", f"Sell QQQ when the US market opens next (~{N(m['px'])}).\nWhy: the market has recovered\nWOLF counted from {N(m['entry'])}. {res()}")
    coin = m['src'] == 'coins'
    name = 'WOLF Crypto' if coin else 'WOLF Swing'; when = 'now' if coin else 'when the US market opens next'   # the names the app uses
    if m['kind'] == 'buy':
        pct = int(100 * STOP[m['src']])
        tested = '📊 Tested on old prices 2018-2026, the 15 biggest coins (not real trades): about 7 of 10 ended in profit, +0.68% on average after 0.2% costs. With 2% costs (1% to buy, 1% to sell, as on eToro) it lost 1.12% on average' if coin else '📊 Tested on old prices 2006-2026 (not real trades): about 68% ended in profit, +0.53% on average after 0.2% costs'
        tg = f"🎯 When to sell: around {N(m['tg'])} ({_pc(m['tg'], m['px'])}), its average price of the last weeks. WOLF sends a SELL alert if you told the app that you bought" if m.get('tg') else '🎯 When to sell: when the bounce is over. WOLF sends a SELL alert if you told the app that you bought'
        amt = AMT + (' - the US market is weak now, so use HALF of your usual money' if m.get('half') else '')
        # owner, 25 Dec 2026 ("bale"): the phone says what the app says. Swing and Crypto have not passed WOLF's bar for a buy call,
        # so the alert still arrives, as "take a look"; the decision is the person's. SELL and STOP alerts are unchanged.
        return (f"👀 Take a look: {t} · {name}", f"{t} reached this rule's buy point, ~{N(m['px'])}. A look, not a buy call. You decide.\nThis rule is not proven well enough for WOLF to say buy. If you still buy: WOLF's own test buys {when}.\n🛑 Stop-loss: {N(m['stop'])} (-{pct}%). Sell if it falls to this price; set it at your broker\n{tg}\n{amt}\n{tested}\n"
                f"⏱ Usually 2 to 10 days. WOLF's own test closes it on {_by(21) if coin else _last(m, 22)} at the latest\nNever with borrowed money.")
    if m['why'] == 'stop':
        # judge, 29 Dec 2026: a share's stop is seen after the close, when nobody can sell; and a stop order that met a price gap may have sold lower, so the reader looks
        return (f"🛑 STOP {t} · {name}", f"{t} fell to the stop-loss ({N(m['px'])}). If you set a stop order at your broker, look there if it has sold. If not, sell {'now' if coin or _reg() else 'when the US market opens next'}.\nWOLF counted from {N(m['entry'])}. {res()}")
    why = 'the bounce is over, the price is back at its average of the last weeks' if m['why'] == 'signal' else 'the longest holding time (20 days) is over'
    return (f"🔴 SELL {t} · {name}", f"Sell {t} {when} (~{N(m['px'])})\nWhy: {why}\nWOLF counted from {N(m['entry'])}. {res()}")

# ---------------- data ----------------
def load_stocks(syms, period='2y'):
    import yfinance as yf
    out = {}
    for i in range(0, len(syms), 200):
        b = syms[i:i + 200]
        for k in range(3):
            try:
                d = yf.download(b, period=period, interval='1d', auto_adjust=True, group_by='ticker', threads=True, progress=False); break
            except Exception as e: print('dl retry', e, flush=True); time.sleep(10)
        for t in b:
            try:
                x = d[t][['Open', 'High', 'Low', 'Close']].dropna()
                if x.index.tz is not None: x.index = x.index.tz_localize(None)
                if len(x) > 260: out[t.replace('^', '')] = x
            except Exception: pass
    return out

def load_coins():
    import urllib.request
    out = {}
    for t in COINS:
        try:
            a = json.load(urllib.request.urlopen(f'https://data-api.binance.vision/api/v3/klines?symbol={t}USDT&interval=1d&limit=800', timeout=20))
            x = pd.DataFrame([[float(r[1]), float(r[2]), float(r[3]), float(r[4])] for r in a], columns=['Open', 'High', 'Low', 'Close'],
                             index=pd.to_datetime([r[0] for r in a], unit='ms'))
            out[t] = x.iloc[:-1] if len(x) and a[-1][6] > time.time() * 1000 else x   # drop the candle that is still open
        except Exception as e: print('coin fail', t, e)
    return out

def live(DD, kind):
    sp = os.path.join(DD, 'm4.json')
    try: S = json.load(open(sp))
    except Exception: S = {}
    eng = os.path.dirname(os.path.abspath(__file__)); msgs = []
    if kind == 'stocks':
        syms = [s.strip() for s in open(os.path.join(eng, 'm4_symbols.txt')) if s.strip()] + ['SPY', 'QQQ', '^VIX']
        raw = load_stocks(syms)
        try:   # a finished session that Yahoo left out (22 Dec 2026) is built from intraday candles; before, the rule skipped that day and its BUY was lost
            sys.path.insert(0, eng); from fillday import fill_many; raw, fd_ = fill_many(raw)
            if fd_: print('m4: missing day filled for', len(fd_), 'symbols', sorted({d for v in fd_.values() for d in v}), flush=True)
        except Exception as e: print('m4: fill failed', type(e).__name__, flush=True)
        et = pd.Timestamp.now(tz='America/New_York')
        if et.hour * 60 + et.minute < 16 * 60 + 5:   # before the close: today's daily candle is not finished -> use only finished candles
            raw = {t: x[(x.index.tz_localize(None) if x.index.tz is not None else x.index).normalize() < et.tz_localize(None).normalize()] for t, x in raw.items()}
        X = {t: indicators(x) for t, x in raw.items() if t not in ('SPY', 'QQQ', 'VIX')}
        day = max(x.index[-1] for x in X.values())
        try:   # the old test rows get the rule's stop once (cheap: only rows not yet checked); saved even when today is already done
            rn = restop(S, raw)
            if rn[0]: print('m4: test rows re-walked with the stop', rn, flush=True); S['at'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()); json.dump(S, open(sp, 'w'), separators=(',', ':'))
        except Exception as e: print('m4: restop failed', e, flush=True)
        if S.get('last_stocks') == str(day.date()): print('m4: already done', day.date()); return
        # market state: WOLF Swing is always on; while the S&P 500 (SPY) is under its EMA200 the buy says "half money". Open trades are managed as always.
        spx = indicators(raw['SPY']) if 'SPY' in raw else None
        if spx is None: print('m4: no SPY data -> no new buys today', flush=True)
        def mkt_on(d):
            if spx is None: return False
            r = spx.loc[d] if d in spx.index else spx[spx.index <= d].iloc[-1]; S['mkt'] = dict(ok=bool(r.C > r.e200), spy=round(float(r.C), 2), e200=round(float(r.e200), 2), d=str(d.date()), avg_kind='EMA 200', px_kind='official close of d'); return bool(r.C > r.e200)
        # catch up days that were missed (engine down or a failed run): open trades get their real fills, stops and sells day by day;
        # no new BUY is opened on a missed day (its "buy at the next open" is already gone). SELL / STOP messages of missed days are still sent.
        last = pd.Timestamp(S['last_stocks']) if S.get('last_stocks') else None
        alld = sorted({d for x in X.values() for d in x.index[-8:]})
        miss = [d for d in alld if last is not None and last < d < day][-5:]
        for d in miss:
            mm = []; mkt_on(d); step(S, X, d, 'stocks', mm, market=False); msgs += [m for m in mm if m['kind'] != 'buy']; print('m4: caught up', d.date(), len(mm), 'messages', flush=True)
        on = mkt_on(day); S.setdefault('mkt', {})['half'] = not on   # the app shows "weak market: half money" instead of a pause
        step(S, X, day, 'stocks', msgs, market=spx is not None, weak=not on)
        if all(k in raw for k in ('SPY', 'QQQ', 'VIX')):
            intense(S, spx, indicators(raw['QQQ']), raw['VIX'].rename(columns={'Close': 'C'}), day, msgs)
        S['last_stocks'] = str(day.date())
        S['view'] = {t: dict(px=round(float(x.C.iloc[-1]), 4), r2=round(float(x.r2.iloc[-1]), 1), fib=round(float(x.fib.iloc[-1]), 3) if x.fib.iloc[-1] == x.fib.iloc[-1] else None,
                             up=bool(x.C.iloc[-1] > x.e200.iloc[-1] and x.e50.iloc[-1] > x.e200.iloc[-1]), mh=round(float(x.mh.iloc[-1]), 4), e20=round(float(x.e20.iloc[-1]), 4)) for t, x in X.items() if t in S['open']}
        S['cands'] = sorted([(round(float(x.r2.iloc[-1]), 1), t) for t, x in X.items() if bool(x.sig.iloc[-1])])[:20]
    else:
        raw = load_coins(); X = {t: indicators(x) for t, x in raw.items()}
        if 'BTC' not in X: return
        day = X['BTC'].index[-1]
        if S.get('last_coins') == str(day.date()): print('m4: coins already done', day.date()); return
        b = X['BTC'].loc[day]; step(S, X, day, 'coins', msgs, market=bool(b.C > b.e200)); S['last_coins'] = str(day.date())
    S.setdefault('start', time.strftime('%Y-%m-%d')); S['closed'] = S['closed'][-2000:]; S['at'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    json.dump(S, open(sp, 'w'), separators=(',', ':'))
    push = []
    for m in msgs:
        ti, bo = text(m); u = f"https://mandanamkl-eng.github.io/wolf/trade/?{m['kind']}=" + __import__('urllib.parse').parse.quote(m['pid']) + f"#{m['t']}"
        push.append(dict(lv='S', title=ti, body=bo, url=u, sym=m['t'], pid=m['pid'], kind=m['kind'], sz=0.5 if m.get('half') else 1)); print('m4', m['kind'], m['t'], flush=True)
    if push:
        sys.path.insert(0, eng); from pushlib import webpush_all, log_alerts; log_alerts(push); webpush_all(push)
    print('m4', kind, day.date(), len(msgs), 'messages', flush=True)

if __name__ == '__main__':
    if sys.argv[1] == 'live': live(sys.argv[2], sys.argv[3])
