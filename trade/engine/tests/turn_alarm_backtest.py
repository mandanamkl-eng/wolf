"""Turn alarm (owner, 23 Dec 2026): "when Cycle and Momentum on 4h and daily both turn up from the bottom, ring; both down from the top, ring".
Point-in-time test: at every CLOSED 4h candle the engine's own cycle code (fm.gprice = Cycle chart, fm.gmomentum = Momentum chart) is run on the candles
known at that moment, never on later ones. state = +1 both lines rising, -1 both falling, 0 mixed. An alarm = the state becomes +1 (or -1) on that candle.
"with daily" = the last closed daily candle has the same state. What followed: price change from the next 4h open over 6 and 12 candles, no cost
(it is an alarm, not a trade), beside the same measure for every candle of the same symbols (any moment).
Run: python3 turn_alarm_backtest.py h1.pkl d1.pkl out.json [n_symbols] [coins]   (h1 = dict symbol -> 1h OHLC, d1 = dict symbol -> daily OHLC)"""
import sys, os, json, pickle, numpy as np, pandas as pd
from multiprocessing import Pool
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import fm
AG = dict(Open='first', High='max', Low='min', Close='last')

def st(c):
    P = fm.gprice(c); M = fm.gmomentum(c)
    if not P or not M: return 0
    return 1 if (P['up'] and M['up']) else -1 if (not P['up'] and not M['up']) else 0

def one(a):
    t, h1, d1, coin = a
    try:
        h1 = h1.dropna(subset=['Close']); h4 = h1.resample('4h', origin='start_day', offset='0h' if coin else '9h30min').agg(AG).dropna()
        if h4.index.tz is not None: h4.index = h4.index.tz_convert('UTC').tz_localize(None)
        d1 = d1.dropna(subset=['Close']); d1.index = d1.index.tz_localize(None) if d1.index.tz is not None else d1.index
        c4 = h4.Close.values; o4 = h4.Open.values; n = len(c4)
        if n < 520: return None
        s4 = np.zeros(n, int)
        for i in range(400, n): s4[i] = st(c4[:i + 1])
        cd = d1.Close.values; first = h4.index[400]; sd = {}
        j0 = max(400, int(np.searchsorted(d1.index.values, np.datetime64(first))) - 2)
        for j in range(j0, len(cd)): sd[d1.index[j]] = st(cd[max(0, j - 1500):j + 1])
        sdS = pd.Series(sd).sort_index()
        # the daily candle of day X is finished only after day X: a 4h candle uses the last daily candle of an EARLIER day
        idx = sdS.index.values; vals = sdS.values
        pos = np.searchsorted(idx, (h4.index.normalize() - pd.Timedelta(days=0)).values, side='left') - 1   # last daily candle strictly before the candle's day
        dstate = np.where(pos >= 0, vals[np.clip(pos, 0, len(vals) - 1)], 0)
        rows = []
        for i in range(401, n - 13):
            f6 = 100 * (c4[i + 6] / o4[i + 1] - 1); f12 = 100 * (c4[i + 12] / o4[i + 1] - 1)
            ev = 1 if (s4[i] == 1 and s4[i - 1] != 1) else -1 if (s4[i] == -1 and s4[i - 1] != -1) else 0
            rows.append((t, str(h4.index[i])[:16], ev, int(dstate[i]), int(s4[i + 1] == s4[i]) if ev else 0, round(f6, 3), round(f12, 3)))
        return rows
    except Exception as e:
        return ('ERR', t, repr(e))

if __name__ == '__main__':
    H = pickle.load(open(sys.argv[1], 'rb')); D = pickle.load(open(sys.argv[2], 'rb')); nmax = int(sys.argv[4]) if len(sys.argv) > 4 else 40; coin = len(sys.argv) > 5
    syms = [t for t in sorted(H) if t in D][:: max(1, len([t for t in H if t in D]) // nmax)][:nmax]
    with Pool(3) as p: R = p.map(one, [(t, H[t], D[t], coin) for t in syms])
    err = [r for r in R if isinstance(r, tuple)]; rows = [x for r in R if isinstance(r, list) for x in r]
    df = pd.DataFrame(rows, columns=['t', 'at', 'ev', 'd', 'stay', 'f6', 'f12'])
    S = lambda q: dict(n=int(len(q)), up6=round(100 * float((q.f6 > 0).mean()), 1), avg6=round(float(q.f6.mean()), 2), up12=round(100 * float((q.f12 > 0).mean()), 1), avg12=round(float(q.f12.mean()), 2)) if len(q) else dict(n=0)
    half = df['at'].sort_values().iloc[len(df) // 2]
    out = dict(made='2026-12-23', symbols=len(set(df.t)), first=df['at'].min(), last=df['at'].max(), errors=len(err), any_moment=S(df),
               up_4h=S(df[df.ev == 1]), up_4h_and_daily=S(df[(df.ev == 1) & (df.d == 1)]), up_4h_against_daily=S(df[(df.ev == 1) & (df.d == -1)]),
               down_4h=S(df[df.ev == -1]), down_4h_and_daily=S(df[(df.ev == -1) & (df.d == -1)]), down_4h_against_daily=S(df[(df.ev == -1) & (df.d == 1)]),
               up_4h_and_daily_first_half=S(df[(df.ev == 1) & (df.d == 1) & (df['at'] < half)]), up_4h_and_daily_second_half=S(df[(df.ev == 1) & (df.d == 1) & (df['at'] >= half)]),
               down_4h_and_daily_first_half=S(df[(df.ev == -1) & (df.d == -1) & (df['at'] < half)]), down_4h_and_daily_second_half=S(df[(df.ev == -1) & (df.d == -1) & (df['at'] >= half)]),
               still_same_next_candle_pct=round(100 * float(df[df.ev != 0].stay.mean()), 1),
               alarms_per_symbol_per_week=dict(four_hour=round(len(df[df.ev != 0]) / max(1, len(df)) * (10 if not coin else 42), 2), with_daily=round(len(df[(df.ev != 0) & (df.d == df.ev)]) / max(1, len(df)) * (10 if not coin else 42), 2)))
    json.dump(out, open(sys.argv[3], 'w'), indent=1); print(json.dumps(out, indent=0)); print(err[:3])
