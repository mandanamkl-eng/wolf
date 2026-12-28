# -*- coding: utf-8 -*-
"""'Check these first today' (owner 17 Dec 2026): ~10 symbols worth a look, each with one plain reason, plus the day's story.
Information only: never a buy signal, never a push. Reads data/c/*.json (daily+weekly candles), data/radar.json, data/news.json.
usage: python focus.py <trade dir>   -> writes <trade dir>/data/focus.json"""
import sys, os, json, re, datetime as dt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wolfdata as W
B = sys.argv[1] if len(sys.argv) > 1 else '.'
D = os.path.join(B, 'data')
now = W.parse(os.environ['WOLF_NOW']) if os.environ.get('WOLF_NOW') else dt.datetime.now(dt.timezone.utc)   # WOLF_NOW: fixed clock for tests
NYD = W.ny(now).strftime('%Y-%m-%d'); SES = W.session(now); PK = W.price_kind(now)
def J(p, d=None):
    try: return json.load(open(p))
    except Exception: return d
html = open(os.path.join(B, 'index.html'), encoding='utf-8').read()
try: SEC = json.loads(re.search(r'const SEC=(\{.*?\});', html).group(1))
except Exception: SEC = {}
NIMP = re.compile(r'\b(earnings|results|guidance|outlook|downgrade[sd]?|upgrade[sd]?|FDA|approv\w*|lawsuit|probe|investigation|acqui\w+|merger|buyout|takeover|recall|bankrupt\w*|CEO|resign\w*|offering|layoffs?|beats?|miss(es|ed)?|plunge\w*|soar\w*|surge\w*|tumble\w*|contract|partnership)\b', re.I)
SN = {'ai': 'AI & chips', 'crypto': 'crypto', 'energy': 'energy', 'software': 'software', 'health': 'health', 'space': 'space', 'beauty': 'consumer'}
news = (J(os.path.join(D, 'news.json'), {}) or {}).get('sym', {})
radar = J(os.path.join(D, 'radar.json'), {}) or {}
NAMES = J(os.path.join(D, 'names.json'), {}) or {}
def about(t, title):
    w = re.sub(r'[^A-Za-z0-9 ]', ' ', NAMES.get(t, '')).split()
    w = [x for x in w if x.lower() not in ('inc', 'corp', 'the', 'group', 'holdings', 'co', 'ltd', 'plc', 'company')]
    return bool(re.search(r'\b' + re.escape(t) + r'\b', title)) or (w and re.search(r'\b' + re.escape(w[0]) + r'\b', title, re.I))
def age_h(s):
    try: return (now - (W.parse(s) or dt.datetime.fromisoformat(str(s).replace(' ', 'T')[:16]).replace(tzinfo=dt.timezone.utc))).total_seconds() / 3600
    except Exception: return 1e9
gap = {}
for x in radar.get('items', []):
    if age_h(x.get('at')) < 20: gap[x['t']] = x
def cday(ts, coin=False):
    """Calendar day of a daily candle (its start, unix seconds): New York day for stocks, UTC day for coins."""
    d = dt.datetime.fromtimestamp(ts, dt.timezone.utc)
    return (d if coin else W.ny(d)).strftime('%Y-%m-%d')
def day_move(g, T, C, coin=False):
    """Data-QA review 7 (19 Dec 2026): '+9.0% yesterday' was the Gap Radar number at the moment of the alert, not the move of the day
    (MU really closed +7.87%). The move of a finished day is now taken from the daily candles, close to close.
    -> (percent, 'close' | 'sofar' | 'pre' | 'alert', day)"""
    days = [cday(t, coin) for t in T]; jd = next((i for i, d in enumerate(days) if d > g.get('rd', '')), None)
    if g.get('ses') == 'pre' and (jd is None or days[jd] >= NYD) and PK == 'pre': return g['g'], 'pre', NYD
    if jd is None or jd < 1 or not C[jd - 1]: return g['g'], 'alert', str(g.get('at', ''))[:10]
    fin = days[jd] < NYD or PK == 'close'
    return round(100 * (C[jd] / C[jd - 1] - 1), 1), ('close' if fin else 'sofar'), days[jd]
rows, sec5 = [], {}; last_days = {}
br = [0, 0]   # breadth: stocks above their 200-day average
cd = os.path.join(D, 'c')
for f in sorted(os.listdir(cd)):
    if not f.endswith('.json'): continue
    t = f[:-5]; c = J(os.path.join(cd, f), {}) or {}
    d = (c.get('1d') or {}).get('ind'); w = (c.get('1w') or {}).get('ind')
    if not d or len(d.get('c') or []) < 30: continue
    C, E2, RS, V = d['c'], d.get('e200') or [], d.get('rsi') or [], d.get('v') or []
    px = C[-1]
    if not px: continue
    coin = SEC.get(t) == 'crypto'
    if d.get('t') and not coin: ld = cday(d['t'][-1]); last_days[ld] = last_days.get(ld, 0) + 1
    r5 = 100 * (px / C[-6] - 1) if C[-6] else 0
    s = SEC.get(t, 'other'); sec5.setdefault(s, []).append(r5)
    if s != 'crypto' and len(E2) == len(C) and E2[-1]: br[1] += 1; br[0] += px >= E2[-1]
    why = []
    if len(E2) == len(C) and E2[-1]:
        up = [C[i] >= E2[i] for i in range(len(C) - 4, len(C))]
        if up[-1] and not all(up): why.append((9, 'just moved above its 200-day average', 'x200'))
        elif not up[-1] and any(up): why.append((7, 'just fell below its 200-day average', 'u200'))
        if up[-1] and RS and RS[-1] and RS[-1] < 35: why.append((6, f'pulled back hard (RSI {RS[-1]:.0f}) while still in an uptrend', 'dip'))
    gm = None
    if t in gap and d.get('t') and len(d['t']) == len(C):
        pc_, gk, gd = day_move(gap[t], d['t'], C, coin); gm = dict(pct=pc_, kind=gk, d=gd, alert=gap[t]['g'], alert_at=gap[t].get('at'))
        when = {'pre': 'in the pre-market', 'sofar': 'so far today', 'alert': 'at the alert'}.get(gk) or ('today, close to close' if gd == NYD else 'on ' + dt.date.fromisoformat(gd).strftime('%a %d %b') + ', close to close')
        if abs(pc_) >= 3: why.append((8, f"{'+' if pc_ > 0 else ''}{pc_}% {when}", 'gap'))
    hi = max((w or {}).get('h', [])[-52:] or d['h'][-200:])
    if px >= hi * 0.98: why.append((6, 'at its 1-year high (breakout watch)', 'hi'))
    if len(V) >= 21 and V[-1]:
        a = sum(V[-21:-1]) / 20
        if a and V[-1] >= 2 * a: why.append((5, f'volume {V[-1] / a:.1f}× its usual', 'vol'))
    nw = [n for n in news.get(t, []) if age_h(n.get('at')) < 24 and NIMP.search(n.get('t', '')) and about(t, n.get('t', ''))]
    if nw: why.append((7, 'important news: ' + nw[0]['t'][:90], 'news'))
    if not why: continue
    why.sort(key=lambda x: -x[0])
    sc = why[0][0] + 0.5 * (len(why) - 1) + (0.5 if s == 'ai' else 0)
    rows.append({'t': t, 'sec': s, 'sc': round(sc, 2), 'why': why[0][1], 'more': [x[1] for x in why[1:3]], 'k': why[0][2], 'r5': round(r5, 1), **({'gap': gm} if gm else {})})
sa = {k: sum(v) / len(v) for k, v in sec5.items() if len(v) >= 5 and k != 'other'}
top = sorted(sa.items(), key=lambda x: -x[1])
best = {k for k, _ in top[:2] if _ > 0}
for r in rows:
    if r['sec'] in best: r['sc'] += 1; r['more'].append(f"{SN.get(r['sec'], r['sec'])} is a strong group this week")
rows.sort(key=lambda r: -r['sc'])
pick, per = [], {}
for r in rows:
    if per.get(r['sec'], 0) >= 3 and r['sec'] != 'other': continue
    per[r['sec']] = per.get(r['sec'], 0) + 1; pick.append(r)
    if len(pick) >= 10: break
story = []
if top: k, v = top[0]; story.append(f"{SN.get(k, k)} strongest ({'+' if v >= 0 else ''}{v:.1f}% in 5 days)")
if len(top) > 1: k, v = top[-1]; story.append(f"{SN.get(k, k)} weakest ({'+' if v >= 0 else ''}{v:.1f}%)")
nx = sum(1 for r in rows if r['k'] == 'x200')
if nx: story.append(f"{nx} stock{'s' if nx > 1 else ''} just moved above the 200-day average")
gr = [r for r in rows if r.get('gap') and r['gap']['kind'] in ('close', 'sofar')]
if gr:
    r = max(gr, key=lambda r: abs(r['gap']['pct'])); story.append(f"biggest move: {r['t']} {'+' if r['gap']['pct'] > 0 else ''}{r['gap']['pct']}% ({'close to close' if r['gap']['kind'] == 'close' else 'so far today'})")
for r in pick: r['more'] = r['more'][:2]
# economic calendar: FOMC meetings from federalreserve.gov (cached a week). CPI / jobs: BLS blocks automated reads, so not yet.
EP = os.path.join(D, 'econ.json'); ec = J(EP, {}) or {}
if age_h(ec.get('at', '2000-01-01')) > 24 * 7:
    try:
        import urllib.request
        h = urllib.request.urlopen(urllib.request.Request('https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm', headers={'User-Agent': 'Mozilla/5.0 (WOLF Trade calendar)'}), timeout=20).read().decode('utf-8', 'ignore')
        MO = {m: i + 1 for i, m in enumerate(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'])}
        ev = []
        for y in (now.year, now.year + 1):
            i = h.find(f'{y} FOMC Meetings')
            if i < 0: continue
            for mo, dd in re.findall(r'fomc-meeting__month[^>]*>\s*<strong>([^<]+)</strong>.*?fomc-meeting__date[^>]*>([^<]+)<', h[i:i + 12000], re.S):
                mo = mo.split('/')[-1].strip(); d2 = re.findall(r'\d+', dd)
                if mo in MO and d2: ev.append({'d': f'{y}-{MO[mo]:02d}-{int(d2[-1]):02d}', 'n': 'Fed rate decision (FOMC)', 'tm': W.fed_oslo(f'{y}-{MO[mo]:02d}-{int(d2[-1]):02d}')})
        if ev: ec = {'at': now.strftime('%Y-%m-%dT%H:%M:%SZ'), 'ev': ev}; json.dump(ec, open(EP, 'w'), separators=(',', ':'))
    except Exception as e: print('econ', e)
today = NYD   # the US trading day, not the UTC date
cal = [e for e in ec.get('ev', []) if today <= e['d'] <= (now + dt.timedelta(days=7)).strftime('%Y-%m-%d')]
co = (J(os.path.join(D, 'company.json'), {}) or {}).get('co', {})
earn = sorted([[t, c.get('nt', '')] for t, c in co.items() if c.get('next') == today])
# data-QA review 6 (19 Dec 2026): the list was built before the open and shown as "today" until the night (MU "+8.5% in 5 days", really +21.1% at the close).
# It is now rebuilt after every refresh and says exactly what it stands on:
#   at = build time · ses = session at the build · data_day = day of the newest daily candle · day_done = that day is finished (official close)
#   when = 'pre' (before the open: numbers are YESTERDAY's close) | 'live' (during the session: today so far) | 'close' (after the close: final for the day)
data_day = max(last_days, key=last_days.get) if last_days else None
day_done = bool(data_day and (data_day < NYD or PK == 'close'))
when = 'close' if (PK == 'close' and data_day == NYD) else 'live' if (SES in ('reg', 'post') and data_day == NYD) else 'pre'
title = {'pre': 'Before the open', 'live': 'During the session', 'close': 'After the close'}[when]
nxt = (now + dt.timedelta(minutes=35)) if SES == 'reg' else None
out = {'at': now.strftime('%Y-%m-%dT%H:%M:%SZ'), 'ses': SES, 'when': when, 'title': title, 'tz': W.NY, 'for_day': NYD, 'data_day': data_day, 'day_done': day_done,
       'next_at': nxt.strftime('%Y-%m-%dT%H:%M:%SZ') if nxt else None,
       'basis': ("yesterday's close (" + str(data_day) + '): the market has not opened yet' if when == 'pre' else "today's prices so far (not final)" if when == 'live' else 'the official close of ' + str(data_day)),
       'story': ' · '.join(story), 'items': pick, 'br': br, 'cal': cal, 'earn': earn, 'fed': next((e['d'] for e in ec.get('ev', []) if e['d'] >= today), None),
       'sec': [[SN.get(k, k), round(v, 1)] for k, v in top]}
json.dump(out, open(os.path.join(D, 'focus.json'), 'w'), separators=(',', ':'))
print('focus', when, data_day, len(rows), 'candidates ->', [r['t'] for r in pick])
