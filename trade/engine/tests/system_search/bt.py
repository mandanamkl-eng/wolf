# WOLF Trade system search: daily bars, signal on the close of day t, BUY at the next open, costs 0.1% per side.
import sys, glob, json, math, numpy as np, pandas as pd, warnings; warnings.filterwarnings('ignore')
from numba import njit
sys.path.insert(0, '/home/claude/wt'); import elcaro
K = elcaro.K
def ema(x, n): return pd.Series(x).ewm(span=n, adjust=False).mean().values
def rsi(c, n):
    d = np.diff(c, prepend=c[0]); u = pd.Series(np.clip(d, 0, None)).ewm(alpha=1 / n, adjust=False).mean().values; dn = pd.Series(np.clip(-d, 0, None)).ewm(alpha=1 / n, adjust=False).mean().values
    return 100 - 100 / (1 + u / np.maximum(dn, 1e-12))
@njit(cache=True)
def sim(O, H, L, C, A, idx, tk, sk, mx, mode, X):
    """idx = signal bars. Entry at O[i+1]. Exit: target entry*(1+tk*A), stop entry*(1-sk*A) (A = ATR% at signal), max mx bars, or extra exit flag X (mode 1: exit at next open after X[j] true).
    Returns per trade: ret (after 0.2% costs), bars held, exit type (1 target, 2 stop, 3 time, 4 rule)."""
    n = len(C); R = np.empty(len(idx)); B = np.empty(len(idx)); T = np.empty(len(idx)); m = 0
    for q in range(len(idx)):
        i = idx[q]
        if i + 2 >= n or A[i] != A[i] or A[i] <= 0: continue
        e = O[i + 1]
        if e != e or e <= 0: continue
        tp = e * (1 + tk * A[i]); sl = e * (1 - sk * A[i]); x = 0.0; t = 0; b = 0
        for j in range(i + 1, min(n, i + 1 + mx)):
            b = j - i
            if j > i + 1 and O[j] <= sl: x = O[j]; t = 2; break
            if j > i + 1 and O[j] >= tp: x = O[j]; t = 1; break
            if L[j] <= sl: x = sl; t = 2; break      # stop first when both are touched in one bar (conservative)
            if H[j] >= tp: x = tp; t = 1; break
            if mode == 1 and X[j] and j + 1 < n: x = O[j + 1]; t = 4; b = j + 1 - i; break
        if t == 0:
            j = min(n - 1, i + mx); x = C[j]; t = 3; b = j - i
        R[m] = x / e - 1 - 0.002; B[m] = b; T[m] = t; m += 1
    return R[:m], B[:m], T[:m]

def prep(df):
    df = df.dropna(subset=['Close']); 
    if len(df) < 400: return None
    O, H, L, C = [df[k].values.astype(float) for k in ('Open', 'High', 'Low', 'Close')]
    v = np.convolve(np.diff(C, prepend=C[0]), K)[:len(C)]; v[:50] = np.nan
    sg = pd.Series(v).rolling(100, min_periods=50).std(ddof=0).values; z = v / sg
    tr = np.maximum(H - L, np.maximum(abs(H - np.roll(C, 1)), abs(L - np.roll(C, 1)))); tr[0] = H[0] - L[0]
    atr = pd.Series(tr).ewm(alpha=1 / 14, adjust=False).mean().values / C
    e9, e21, e50, e200 = ema(C, 9), ema(C, 21), ema(C, 50), ema(C, 200); r14 = rsi(C, 14); r2 = rsi(C, 2)
    up = np.zeros(len(C), bool); up[2:] = (v[2:] > v[1:-1]) & (v[1:-1] <= v[:-2])     # the line turned up on this close
    dn = np.zeros(len(C), bool); dn[2:] = (v[2:] < v[1:-1]) & (v[1:-1] >= v[:-2])
    zp = np.roll(z, 1); r14p = np.roll(r14, 1)
    dvol = (pd.Series(C * df['Volume'].values).rolling(20).mean().values)
    return dict(t=df.index.values, O=O, H=H, L=L, C=C, A=atr, z=z, zp=zp, up=up, dn=dn, e9=e9, e21=e21, e50=e50, e200=e200, r14=r14, r14p=r14p, r2=r2, dvol=dvol)

def entries(d):
    C, z, zp, up = d['C'], d['z'], d['zp'], d['up']; e9, e21, e50, e200 = d['e9'], d['e21'], d['e50'], d['e200']; r14, r14p, r2 = d['r14'], d['r14p'], d['r2']
    ok = np.arange(len(C)) > 260; liq = d['dvol'] > 5e6; ok = ok & liq & (C > 3)
    tr200 = C > e200; upT = e50 > e200
    x921 = (e9 > e21) & (np.roll(e9, 1) <= np.roll(e21, 1))
    E = {}
    E['ML15'] = up & (zp <= -1.5)                                   # Mandana line turn-up from <= -1.5 sigma
    E['ML20'] = up & (zp <= -2.0)
    E['ML15_T200'] = E['ML15'] & tr200
    E['ML15_UP'] = E['ML15'] & upT
    E['ML15_DN'] = E['ML15'] & ~upT
    E['ML10_UP'] = up & (zp <= -1.0) & upT
    E['RSI30x_T200'] = (r14 > 30) & (r14p <= 30) & tr200            # RSI back above 30, stock above its 200 EMA
    E['RSI35turn_UP'] = (r14 > r14p) & (r14p < 35) & upT
    E['RSI2_10_T200'] = (r2 < 10) & tr200
    E['RSI2_5_T200'] = (r2 < 5) & tr200
    E['X921_T50'] = x921 & (C > e50)
    E['X921_UP'] = x921 & (C > e50) & upT
    E['PB21'] = (e9 > e21) & (e21 > e50) & (d['L'] <= e21) & (C > e21) & (C > d['O'])      # pullback to the 21 EMA in an up-trend, green day
    E['PB50'] = (e21 > e50) & upT & (d['L'] <= e50) & (C > e50) & (C > d['O'])
    E['BL_ML15_RSI40_UP'] = E['ML15'] & (r14p < 40) & upT           # blend: line turn-up + RSI low + up-trend
    E['BL_ML10_RSI35_UP'] = up & (zp <= -1.0) & (r14p < 35) & upT
    E['BL_ML15_RSI2_UP'] = E['ML15'] & (np.roll(r2, 1) < 15) & upT
    E['BL_ML_PB50'] = up & (zp <= -1.0) & upT & (C > e50) & (pd.Series(d['L']).rolling(5).min().values <= e50 * 1.01)   # line turns up right at the 50 EMA
    E['BL_ML_ABOVE9'] = E['ML15'] & upT & (C > e9)                  # line turn-up confirmed by a close back above the 9 EMA
    E['BL_ML20_RSI30'] = E['ML20'] & (r14p < 30)
    E['BASE'] = np.arange(len(C)) % 17 == 5                          # baseline: any day (every 17th), for comparison
    E['BASE_UP'] = E['BASE'] & upT
    return {k: np.where(v & ok)[0][:] for k, v in E.items()}
EXITS = [(tk, sk, mx) for tk in (1.5, 2.5, 4.0) for sk in (1.5, 2.5, 4.0) for mx in (10, 20, 40)]

if __name__ == '__main__':
    files = sorted(glob.glob('d/b*.pkl')); rows = []; nsym = 0
    for f in files:
        D = pd.read_pickle(f)
        for s in D.columns.get_level_values(0).unique():
            if s.startswith('^') or s in ('SPY', 'QQQ'): continue
            d = prep(D[s])
            if d is None: continue
            nsym += 1; E = entries(d); yr = d['t'].astype('datetime64[Y]').astype(int) + 1970
            for name, idx in E.items():
                if not len(idx): continue
                idx = idx.astype(np.int64)
                for (tk, sk, mx) in EXITS:
                    R, B, T = sim(d['O'], d['H'], d['L'], d['C'], d['A'], idx, tk, sk, mx, 0, d['up'])
                    y = yr[idx[:len(R)]]
                    for per, msk in (('train', y <= 2016), ('test', y >= 2017)):
                        r = R[msk]
                        if len(r): rows.append((name, tk, sk, mx, per, len(r), r.sum(), (r > 0).sum(), r[r > 0].sum(), -r[r < 0].sum(), B[msk].sum()))
                # rule exits: sell when the line turns down from >= +1 (mode 1), with a wide 4 ATR stop, 60 bars max
                X = d['dn'] & (d['zp'] >= 1.0); R, B, T = sim(d['O'], d['H'], d['L'], d['C'], d['A'], idx, 99.0, 4.0, 60, 1, X); y = yr[idx[:len(R)]]
                for per, msk in (('train', y <= 2016), ('test', y >= 2017)):
                    r = R[msk]
                    if len(r): rows.append((name, -1, 4.0, 60, per, len(r), r.sum(), (r > 0).sum(), r[r > 0].sum(), -r[r < 0].sum(), B[msk].sum()))
                X = d['r14'] > 70; R, B, T = sim(d['O'], d['H'], d['L'], d['C'], d['A'], idx, 99.0, 4.0, 60, 1, X); y = yr[idx[:len(R)]]
                for per, msk in (('train', y <= 2016), ('test', y >= 2017)):
                    r = R[msk]
                    if len(r): rows.append((name, -2, 4.0, 60, per, len(r), r.sum(), (r > 0).sum(), r[r > 0].sum(), -r[r < 0].sum(), B[msk].sum()))
                X = d['C'] < d['e21']; R, B, T = sim(d['O'], d['H'], d['L'], d['C'], d['A'], idx, 99.0, 4.0, 120, 1, X); y = yr[idx[:len(R)]]
                for per, msk in (('train', y <= 2016), ('test', y >= 2017)):
                    r = R[msk]
                    if len(r): rows.append((name, -3, 4.0, 120, per, len(r), r.sum(), (r > 0).sum(), r[r > 0].sum(), -r[r < 0].sum(), B[msk].sum()))
        print(f, nsym, flush=True)
    df = pd.DataFrame(rows, columns=['rule', 'tk', 'sk', 'mx', 'per', 'n', 'sum', 'w', 'gp', 'gl', 'bars'])
    g = df.groupby(['rule', 'tk', 'sk', 'mx', 'per']).sum().reset_index()
    g['win'] = 100 * g.w / g.n; g['avg'] = 100 * g['sum'] / g.n; g['pf'] = g.gp / g.gl; g['hold'] = g.bars / g.n; g['perday'] = g.avg / g.hold
    g.to_pickle('res1.pkl'); print('symbols', nsym)
