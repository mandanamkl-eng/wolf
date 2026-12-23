"""How far does a price really move until the next turns of the cycle line? (23 Dec 2026, owner: "5%, 9% in 5 minutes is not rational, and the timeframes must agree")
Walk-forward on real candles (Yahoo): 36 US stocks/funds + 5 coins, 5m, 15m, 1h, 4h, 1d. At every start only the candles until then are given to fm.gprice, the first four turns
within 14 days are taken exactly as the app does (gdSeq), and the size shown is compared with what the price then did.
Same model as turnR / turnPath / daySize / volUnits in trade/index.html: constants fitted on the first half of the starts of each timeframe, checked on the second half.
Run:  python3 turn_size_walkforward.py <folder for the candles>   (about 1 minute, writes turn_size_walkforward.json next to this file)"""
import concurrent.futures as cf, json, os, sys, time, urllib.request
import numpy as np, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..')); import fm
SYMS = 'MU MO AAPL MSFT NVDA AMD TSLA SPY QQQ AMZN GOOGL META JPM XOM WMT COST NFLX AVGO ORCL CRM INTC BA DIS KO PEP V PLTR COIN SMCI PFE CVX CAT UNH GLD TLT SMH BTC-USD ETH-USD SOL-USD XRP-USD DOGE-USD'.split()
SRC = {'5m': 'range=60d&interval=5m', '15m': 'range=60d&interval=15m', '1hx': 'range=730d&interval=60m&includePrePost=true', '1d': 'range=10y&interval=1d', '1dmax': 'period1=0&period2=4102444800&interval=1d'}
WK = .65                                   # a weekend day of a coin, in weekdays
ON, PRE, RT, POST = .10, .13, .45, .32     # night, pre-market, regular session, after-hours: share of one day's variance
RTH = np.array([.261, .153, .109, .076, .057, .051, .042, .037, .033, .036, .036, .035, .075]); RTH /= RTH.sum()   # half hours 09:30 ... 15:30
CX = np.array([0, 240, 570] + [600 + 30 * i for i in range(13)] + [1020, 1080, 1200, 1440], float)
CY = np.array([0, ON, ON + PRE] + [ON + PRE + RT * RTH[:i + 1].sum() for i in range(13)] + [ON + PRE + RT + POST * .55, ON + PRE + RT + POST * .9, 1, 1])
MIN = {'5m': 5, '15m': 15, '1h': 60, '4h': 240}

def get(a):
    s, k, d = a; p = f'{d}/{s}_{k}.json'
    if os.path.exists(p): return
    for i in range(4):
        try:
            u = urllib.request.Request(f'https://query1.finance.yahoo.com/v8/finance/chart/{s}?{SRC[k]}', headers={'User-Agent': 'Mozilla/5.0'})
            r = json.load(urllib.request.urlopen(u, timeout=30))['chart']['result'][0]; q = r['indicators']['quote'][0]['close']; c = (r['indicators'].get('adjclose') or [{}])[0].get('adjclose') or q
            o = [(t, x) for t, x in zip(r['timestamp'], c) if x]; json.dump(dict(t=[x[0] for x in o], c=[x[1] for x in o]), open(p, 'w')); return
        except Exception: time.sleep(2 * (i + 1))

def load(d, s, k):
    j = json.load(open(f'{d}/{s}_{k}.json')); x = pd.Series(j['c'], index=pd.to_datetime(j['t'], unit='s', utc=True).tz_convert('America/New_York')); return x[~x.index.duplicated()]

def clock(ix, cr, tdays):
    """Movement so far in normal days, at each time."""
    if cr:
        t = ix.tz_convert('UTC').as_unit('s').asi8 / 86400.; w = np.floor(t); k = (w + 4) % 7; f = t - w   # k 0 = Sunday
        return (w + 4) // 7 * (5 + 2 * WK) + np.where(k == 0, f * WK, np.where(k == 6, WK + 5 + f * WK, WK + k - 1 + f))
    o = np.array([d.toordinal() for d in ix.date]); return np.searchsorted(tdays, o, 'left') + np.where(np.isin(o, tdays), np.interp(ix.hour * 60 + ix.minute, CX, CY), 0)

def day_size(r):
    """One normal day: last 199 daily moves, the 5% largest capped, 70% weight on the last 40."""
    a = np.abs(r[-199:]); c = np.minimum(a, np.quantile(a, .95)); return np.sqrt(.7 * np.mean(c[-40:] ** 2) + .3 * np.mean(c ** 2))

def turns(g):
    f = [g['w0']] + g['f']; rng = (max(f) - min(f)) or 1; ex = []
    for t in range(1, len(f) - 1):
        if f[t] < f[t - 1] and f[t] <= f[t + 1]: ex.append((-1, t, f[t]))
        elif f[t] > f[t - 1] and f[t] >= f[t + 1]: ex.append((1, t, f[t]))
    while len(ex) > 1:
        d = [abs(ex[i][2] - ex[i + 1][2]) for i in range(len(ex) - 1)]; b = int(np.argmin(d))
        if d[b] >= .02 * rng: break
        del ex[b:b + 2]
    return ex[:4]

def run(a):
    s, d = a; cr = s.endswith('-USD'); D1 = load(d, s, '1d'); r = np.diff(np.log(D1.values)); dd = np.array([x.toordinal() for x in D1.index.date[1:]])
    hx = load(d, s, '1hx'); hx = hx[hx.index.minute == 0] if cr else hx[(hx.index.hour >= 4) & (hx.index.hour < 20) & hx.index.minute.isin([0, 30])]
    F = {'5m': load(d, s, '5m'), '15m': load(d, s, '15m'), '1h': hx, '4h': hx.resample('4h', origin='start_day').last().dropna(), '1d': D1}
    td = np.array(sorted({x.toordinal() for v in (D1, F['15m'], hx) for x in v.index.date})); out = []
    for k, x in F.items():
        if k != '1d': x = x[-6000:]
        c, N = x.values, len(x)
        if N < 700: continue
        m = x.index.hour * 60 + x.index.minute; day = x.index.normalize()
        if cr: end = day + pd.Timedelta(days=1) if k == '1d' else x.index + pd.Timedelta(minutes=MIN[k])
        elif k == '1d': end = day + pd.Timedelta(minutes=960)
        else:
            e = np.minimum(m + MIN[k], 1200)
            if k == '1h': e = np.where(m == 540, 570, np.where((m >= 570) & (m % 60 == 30), np.minimum(m + 60, 960), e))
            end = day + pd.to_timedelta(e, unit='m')
        U, lc, ts = clock(end, cr, td), np.log(c), end.as_unit('s').asi8; R = np.diff(lc); n0 = max(600, min(1001, N - 300))
        for i in range(n0, N - 3, max(5, (N - n0 - 30) // 70)):
            j = np.searchsorted(dd, x.index[i].toordinal()) - 1   # finished days only
            g = fm.gprice(c[max(0, i - 1000):i + 1]) if j >= 200 else None
            if not g: continue
            sd, old, pi, po = day_size(r[:j]), R[i - 300:i].std(), i, 0.
            for q, (up, n, _) in enumerate(turns(g)):
                e = i + n
                if e >= N or ts[e] - ts[i] > 14 * 86400: break
                v0 = up * old * np.sqrt(n) * ((.87 if up > 0 else .9) if cr else (1. if up > 0 else .82))   # the size shown before 23 Dec 2026
                out.append((s, cr, k, ts[i], q, up, (ts[e] - ts[i]) / 3600, (ts[e] - ts[pi]) / 3600, sd * np.sqrt(U[e] - U[i]), sd * np.sqrt(max(0, U[e] - U[pi])), lc[e] - lc[i], lc[e] - lc[pi], v0 - po, v0)); pi, po = e, v0
    return out

if __name__ == '__main__':
    d = sys.argv[1]; os.makedirs(d, exist_ok=True)
    with cf.ThreadPoolExecutor(5) as ex: list(ex.map(get, [(s, k, d) for s in SYMS for k in SRC]))
    with cf.ProcessPoolExecutor() as ex: rows = [z for y in ex.map(run, [(s, d) for s in SYMS]) for z in y]
    T = pd.DataFrame(rows, columns='s cr tf t q up h dh n0 n1 r dr ostep old'.split()); T = T[(T.n0 > 0) & (T.n1 > 0)]; T['fit'] = T.groupby(['cr', 'tf']).t.transform(lambda v: v < v.quantile(.5))
    pc = lambda x: round(100 * float(x), 1); res = {'turns': len(T), 'symbols': int(T.s.nunique())}
    for cr, nm, C in ((False, 'stocks', (.76, 1.18)), (True, 'coins', (.67, 1.10))):
        G = T[T.cr == cr]; z = (G.r.abs() / G.n0); f = {'fitted_half': round(float(z[G.fit].quantile(.5)), 3), 'fitted_range': round(float(z[G.fit].quantile(.7)), 3), 'used': C}; G = G[~G.fit]
        H = pd.cut(G.dh, [0, 1, 3, 8, 24, 72, 400], labels=['<1h', '1-3h', '3-8h', '8-24h', '1-3d', '3-14d'])
        stat = lambda g: dict(n=len(g), in_range=pc((g.r.abs() <= C[1] * g.n0).mean()), in_half_range=pc((g.r.abs() <= C[0] * g.n0).mean()), step_smaller_than_shown=pc((g.dr.abs() <= C[0] * g.n1).mean()), step_shown_pct=round(100 * float((C[0] * g.n1).median()), 2),
                              step_real_pct=round(100 * float(g.dr.abs().median()), 2), step_shown_before_pct=round(100 * float(g.ostep.abs().median()), 2), direction_right=pc((np.sign(g.dr) == g.up).mean()))
        res[nm] = {'constants': f, 'all': stat(G), 'by_timeframe': {k: stat(g) for k, g in G.groupby('tf')}, 'by_length_of_step': {str(k): stat(g) for k, g in G.groupby(H, observed=True)}}
        if not cr: res['MU'], res['MO'] = ({str(k): stat(g) for k, g in G[G.s == q].groupby(H[G.s == q], observed=True)} for q in ('MU', 'MO'))
    json.dump(res, open(os.path.join(HERE, 'turn_size_walkforward.json'), 'w'), indent=1); print(json.dumps(res))
