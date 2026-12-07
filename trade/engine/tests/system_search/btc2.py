# the same system search on Binance crypto (1d and 4h). Costs 0.2%/side (Binance taker 0.1% + slippage).
# Universe = every USDT pair trading today (522). Survivor bias is smaller than stocks (delisted pairs missing) - noted in the report.
import sys, glob, numpy as np, pandas as pd, bt, warnings; warnings.filterwarnings('ignore')
IV = sys.argv[1] if len(sys.argv) > 1 else '1d'
SPLIT = pd.Timestamp('2024-01-01')   # train < 2024, test >= 2024 (most alts only exist since 2020)
rows = []
for f in sorted(glob.glob(f'c/*_{IV}.pkl')):
    sym = f.split('/')[-1].split('_')[0]
    df = pd.read_pickle(f)
    if len(df) < 400: continue
    df['Volume'] = df['QV'] / df['Close']
    d = bt.prep(df)
    if d is None: continue
    d['dvol'] = pd.Series(df['QV'].values).rolling(20).mean().values   # dollar volume = quote volume
    E = bt.entries(d)
    liq = d['dvol'] > (2e6 if IV == '1d' else 3e5)
    tt = pd.DatetimeIndex(d['t'])
    X70 = d['r14'] > 70
    for name, idx in E.items():
        idx = idx[liq[idx]].astype(np.int64)
        if not len(idx): continue
        mx = 60 if IV == '1d' else 90
        R, B, T = bt.sim(d['O'], d['H'], d['L'], d['C'], d['A'], idx, 99.0, 4.0, mx, 1, X70)
        R -= 0.002   # extra slippage vs the stock test
        y = tt[idx[:len(R)]]
        for per, msk in (('train', y < SPLIT), ('test', y >= SPLIT)):
            r = R[msk.values if hasattr(msk,'values') else msk]
            if len(r): rows.append((name, 'rsi70', per, len(r), r.sum(), (r > 0).sum(), r[r > 0].sum(), -r[r < 0].sum(), B[msk].sum()))
        for tk, sk in ((2.5, 2.5), (4.0, 2.5)):
            R, B, T = bt.sim(d['O'], d['H'], d['L'], d['C'], d['A'], idx, tk, sk, mx, 0, X70)
            R -= 0.002
            y = tt[idx[:len(R)]]
            for per, msk in (('train', y < SPLIT), ('test', y >= SPLIT)):
                r = R[msk.values if hasattr(msk,'values') else msk]
                if len(r): rows.append((name, f't{tk}s{sk}', per, len(r), r.sum(), (r > 0).sum(), r[r > 0].sum(), -r[r < 0].sum(), B[msk].sum()))
df = pd.DataFrame(rows, columns=['rule', 'exit', 'per', 'n', 'sum', 'w', 'gp', 'gl', 'bars'])
g = df.groupby(['rule', 'exit', 'per']).sum().reset_index()
g['win'] = 100 * g.w / g.n; g['avg'] = 100 * g['sum'] / g.n; g['pf'] = g.gp / g.gl; g['hold'] = g.bars / g.n
g.to_pickle(f'resc_{IV}.pkl')
t = g[(g.per == 'test') & (g.n > 400)].sort_values('pf', ascending=False)
pd.set_option('display.width', 220)
print(t[['rule', 'exit', 'n', 'win', 'avg', 'pf', 'hold']].head(18).to_string(index=False))
print('--- train for the same top rules ---')
tr = g[g.per == 'train'].set_index(['rule', 'exit'])
for _, r in t.head(10).iterrows():
    k = (r['rule'], r['exit'])
    if k in tr.index: q = tr.loc[k]; print(k, 'n', int(q.n), 'avg', round(q.avg, 2), 'win', round(q.win, 1), 'pf', round(q.pf, 2))
