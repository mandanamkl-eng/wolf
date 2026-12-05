# -*- coding: utf-8 -*-
"""ELC-FM cycle composite forecast, line-for-line port of our TradingView scripts:
   price  = ELC_FM_Price.pine (v26, 22 Oct 2026): band-pass EMA(fast)-EMA(slow) of close, K strongest DFT cycles, least squares, 200 bars ahead,
            near-term start from the Ehlers band-pass velocity (tau 15), drawn on the candles (trend EMA(slow) + cycle).
   momentum = ELC_FM.pine, mode 'Momentum (exact Elcaro VOL)': band-pass EMA(VOL,5)-EMA(VOL,100) of the exact Elcaro VOL, W 1001, K 8, pMax 100."""
import math
import numpy as np

KV = [0.128392, 0.214377, 0.261650, 0.276059, 0.264432, 0.233725, 0.190446, 0.140294, 0.087985, 0.037197, -0.009395, -0.050016, -0.083668, -0.109982, -0.129078, -0.141429, -0.147744, -0.148871, -0.145714, -0.139174, -0.130102, -0.119272, -0.107360, -0.094940, -0.082479, -0.070347, -0.058821, -0.048097, -0.038302, -0.029507, -0.021737, -0.014979, -0.009195, -0.004330, -0.000315, 0.002923, 0.005462, 0.007374, 0.008730, 0.009594, 0.010023, 0.010066, 0.009766, 0.009154, 0.008259, 0.007098, 0.005685, 0.004029, 0.002133]

def pema(x, n):
    """Pine ta.ema: na until n valid values, seeded with their SMA, then alpha = 2/(n+1)."""
    out = np.full(len(x), np.nan); a = 2.0 / (n + 1); buf = []; e = None
    for i, v in enumerate(x):
        if v is None or not np.isfinite(v):
            continue
        if e is None:
            buf.append(v)
            if len(buf) == n: e = sum(buf) / n; out[i] = e
        else:
            e = a * v + (1 - a) * e; out[i] = e
    return out

def pstdev(x, n):
    """Pine ta.stdev (population) on the last n values."""
    w = x[-n:]; w = w[np.isfinite(w)]
    return float(np.std(w)) if len(w) else float('nan')

def hvv(c):
    c = np.asarray(c, float); out = np.full(len(c), np.nan)
    for t in range(49, len(c)):
        s = 0.0
        for i in range(49): s += KV[i] * (c[t - i] - c[t - i - 1])
        out[t] = s
    return out

def fit(x, W, K, pMax, pMin=8):
    """Window, DFT power on integer periods, local maxima, K strongest, normal equations + ridge 1e-6. Returns comp(t) and n."""
    N = len(x); n = min(W, N - 20)
    if n <= 50: return None
    w = np.nan_to_num(np.asarray(x[N - n:], float)); mu = w.mean(); w = w - mu
    pm = min(pMax, n // 2); P = np.arange(pMin, pm + 1); i = np.arange(n)
    pw = np.array([(w * np.cos(2 * math.pi / p * i)).sum() ** 2 + (w * np.sin(2 * math.pi / p * i)).sum() ** 2 for p in P])
    cand = [(pw[j], int(P[j])) for j in range(len(P)) if (j == 0 or pw[j] >= pw[j - 1]) and (j == len(P) - 1 or pw[j] >= pw[j + 1])]
    per = []
    for _ in range(min(K, len(cand))):   # strongest first; ties keep the first (shortest period), like Pine
        bi = max(range(len(cand)), key=lambda j: (cand[j][0], -j)); per.append(cand[bi][1]); cand[bi] = (-1.0, cand[bi][1])
    X = [np.ones(n)]
    for p in per: X += [np.cos(2 * math.pi / p * i), np.sin(2 * math.pi / p * i)]
    X = np.array(X).T; A = X.T @ X + 1e-6 * np.eye(X.shape[1]); b = np.linalg.solve(A, X.T @ w)
    def comp(t):
        t = np.asarray(t, float); v = np.full(t.shape, b[0])
        for q, p in enumerate(per): v = v + b[1 + 2 * q] * np.cos(2 * math.pi / p * t) + b[2 + 2 * q] * np.sin(2 * math.pi / p * t)
        return v + mu
    return comp, n, per

def params(tf, crypto):
    """ELC_FM_Price v26 inputs per timeframe (incl. crypto / stock overrides)."""
    if tf in ('1w', '2w', '1M'): return 5, 150, 800, 4, 200
    if tf == '1d': return (5, 60, 1200, 4, 200) if crypto else (10, 100, 800, 8, 200)
    if tf == '15m': return 20, 200, 800, 8, 150
    if tf in ('30m', '1h'): return 5, 60, 1200, 6, 200
    return (5, 100, 1200, 4, 150) if crypto else (10, 100, 1200, 8, 200)   # 4h, 8h

def bandpass(src, P=60, delta=0.3):
    beta = math.cos(2 * math.pi / P); gam = 1 / math.cos(4 * math.pi * delta / P); al = gam - math.sqrt(gam * gam - 1)
    bp = np.zeros(len(src))
    for t in range(len(src)):
        s2 = src[t - 2] if t >= 2 else src[t]
        bp[t] = 0.5 * (1 - al) * (src[t] - s2) + beta * (1 + al) * (bp[t - 1] if t >= 1 else 0) - al * (bp[t - 2] if t >= 2 else 0)
    return bp

def price(c, tf, crypto, back=100, H=200, tau=15, lag=3):
    """Price cycle wave (own scale over the candles): past = fitted composite, future = composite with the Elcaro-like near-term start."""
    c = np.asarray(c, float); fa, sl, W, K, pM = params(tf, crypto)
    x = pema(c, fa) - pema(c, sl); f = fit(x, W, K, pM)
    if f is None: return None
    comp, n, per = f; tr = pema(c, sl); N = len(c)
    bp = bandpass(c); vel = (bp[-1] - bp[-1 - lag]) / lag
    sc = pstdev(x, 300) / pstdev(bp, 300); sc = sc if np.isfinite(sc) and sc > 0 else 1.0
    bk = min(back, n - 1); past = comp(np.arange(n - 1 - bk, n))   # default 'Draw on the candles' = OFF: pure wave on its own (left) scale over the candles, like Elcaro
    c0 = float(comp(n - 1)); k = np.arange(1, H + 1); cfC = comp(n - 1 + k); wk = np.exp(-k / tau)
    cf = c0 + wk * vel * sc * tau * (1 - np.exp(-k / tau)) + (1 - wk) * (cfC - c0)
    fut = cf
    return dict(p=[float(f'{v:.6g}') for v in past[-back:]], f=[float(f'{v:.6g}') for v in fut], cy=per, **turn(comp, n), hi=int(np.argmax(fut) + 1), lo=int(np.argmin(fut) + 1))

def momentum(c, sN, back=100, H=200):
    """Momentum cycle on the exact VOL, in the same units as the Mandana line chart (VOL / sigma now)."""
    v = hvv(c); x = pema(v, 5) - pema(v, 100); f = fit(x, 1001, 8, 100)
    if f is None: return None
    comp, n, per = f; bk = min(back, n - 1)
    past = comp(np.arange(n - 1 - bk, n)) / sN; fut = comp(n - 1 + np.arange(1, H + 1)) / sN
    return dict(p=[round(float(a), 3) for a in past[-back:]], f=[round(float(a), 3) for a in fut], cy=per, **turn(comp, n))

def turn(comp, n, tw=2):
    """Cycle low / high at the current bar (ELC_FM_Price arrows, without the z filter) and the next turn ahead."""
    t = np.arange(n - 1 - 40, n - 1 + 201); y = comp(t); i0 = 40
    d = np.sign(np.diff(y)); nxt = next((k for k in range(i0, len(d)) if d[k] != d[i0]), None)
    cN = y[i0]; around = [q for q in range(-tw - 3, tw + 4) if q and abs(q) > tw]
    lo = all(y[i0 + q] >= cN - 1e-12 for q in around); hi = all(y[i0 + q] <= cN + 1e-12 for q in around)
    return dict(up=bool(d[i0] > 0), nt=(nxt - i0 + 1) if nxt is not None else None, now=('low' if lo and y[i0] - y[i0 - tw - 3] <= 0 else 'high' if hi and y[i0] - y[i0 - tw - 3] >= 0 else ''))
