"""TEST: replay the LIVE code (m4.step / m4.intense) day by day over 2005-2026 and compare every trade with an independent
reference implementation of the same rule. Pass = identical trades."""
import sys, time, types, numpy as np, pandas as pd
sys.path.insert(0, '.'); import m4
D = np.load('/home/claude/m4/stocks.npz'); dates = pd.to_datetime(D['dates']); syms = [s.replace('^', '') for s in D['syms']]
t0 = time.time()
class Fast:   # read-only frame wrapper with the same interface the live code uses (x.index membership, x.loc[day].field)
    def __init__(s, f): s.f = f; s.index = set(f.index); s.cols = {c: f[c].values for c in f.columns}; s.pos = {d: i for i, d in enumerate(f.index)}
    @property
    def loc(s): return s
    def __getitem__(s, d): i = s.pos[d]; return types.SimpleNamespace(**{c: v[i] for c, v in s.cols.items()})
FR = {}
for k, t in enumerate(syms):
    if t in ('VIX',): continue
    df = pd.DataFrame({'Open': D['O'][k], 'High': D['H'][k], 'Low': D['L'][k], 'Close': D['C'][k]}, index=dates).dropna()
    if len(df) > 300: FR[t] = m4.indicators(df)
X = {t: Fast(f) for t, f in FR.items() if t not in ('SPY', 'QQQ')}
print('indicators', round(time.time() - t0), 's', flush=True)
# ---- live code, day by day
S = {}; msgs = []; T0 = dates.searchsorted(pd.Timestamp('2005-01-01'))
spy, qqq = FR['SPY'], FR['QQQ']; vix = pd.DataFrame({'C': D['C'][list(D['syms']).index('^VIX')]}, index=dates)
for d in dates[T0:]:
    sr = spy.loc[d] if d in spy.index else None
    m4.step(S, X, d, 'stocks', msgs, market=sr is not None, weak=bool(sr is not None and not sr.C > sr.e200)); m4.intense(S, spy, qqq, vix, d, msgs)
live = pd.DataFrame([c for c in S['closed'] if c['kind'] == 'stocks'])
print('replay', round(time.time() - t0), 's', len(live), 'trades', flush=True)
# ---- independent reference (array based, written separately)
ref = []; sigs = {t: f.sig.values for t, f in FR.items()}; ex = {t: f.exit.values for t, f in FR.items()}
idx = {t: f.index for t, f in FR.items()}; busy = {}; wk = {}
allidx = dates[T0:]
pos = {t: {d: i for i, d in enumerate(f.index)} for t, f in FR.items()}
openp = {}
_sc = D['C'][list(D['syms']).index('SPY')]; _ok = ~np.isnan(_sc); _sv = _sc[_ok]; _e = np.empty_like(_sv); _e[0] = _sv[0]
for _i in range(1, len(_sv)): _e[_i] = _e[_i - 1] + (2 / 201) * (_sv[_i] - _e[_i - 1])
MK = {d: bool(v > e) for d, v, e in zip(dates[_ok], _sv, _e)}
for d in allidx:
    # exits / fills
    for t in list(openp):
        f = FR[t]
        if d not in pos[t]: continue
        i = pos[t][d]; p = openp[t]
        if p['e'] is None:
            if d <= p['s']: continue
            p['e'] = i; p['n'] = 0
        elif p['x'] is not None:
            if d <= p['x']: continue
            ref.append((t, str(p['s'].date()), str(f.index[p['e']].date()), str(d.date()), round(100 * (f.O.values[i] / f.O.values[p['e']] - 1 - .002), 2))); del openp[t]; continue
        else: p['n'] += 1
        if f.L.values[i] <= p['st']:   # safety stop
            xp = min(f.O.values[i], p['st']); ref.append((t, str(p['s'].date()), str(f.index[p['e']].date()), str(d.date()), round(100 * (xp / f.O.values[p['e']] - 1 - .002), 2))); del openp[t]; continue
        if ex[t][i] or p['n'] >= 20: p['x'] = d
    w = int((d - pd.Timestamp('2000-01-03')).days // 7); room = 1 if wk.get(w, 0) < 3 else 0   # best signal of the day, at most 3 a week
    if room > 0 and d in MK:   # always on (a day needs an S&P 500 candle); under the trend the message says half money
        c = sorted((FR[t].r2.values[pos[t][d]], t) for t in X if t not in openp and d in pos[t] and sigs[t][pos[t][d]])
        for r2, t in c[:room]: openp[t] = dict(s=d, e=None, x=None, st=round(FR[t].C.values[pos[t][d]] * 0.85, 6)); wk[w] = wk.get(w, 0) + 1
R = pd.DataFrame(ref, columns=['t', 'sig_d', 'entry_d', 'exit_d', 'r'])
a = set(map(tuple, live[['t', 'sig_d', 'entry_d', 'exit_d', 'r']].values.tolist())); b = set(map(tuple, R.values.tolist()))
print(f'live {len(a)} trades, reference {len(b)} trades, identical {len(a & b)}, only live {len(a - b)}, only ref {len(b - a)}')
for lo, hi in ((2005, 2015), (2016, 2026)):
    x = live[(live.sig_d >= f'{lo}') & (live.sig_d < f'{hi + 1}')].r / 100
    print(f'LIVE CODE {lo}-{hi}: n={len(x)} {len(x) / ((hi - lo + 1) * 52):.1f}/wk win {100 * (x > 0).mean():.1f}% avg {100 * x.mean():+.2f}% PF {x[x > 0].sum() / -x[x < 0].sum():.2f} worst {100 * x.min():.0f}%')
it = pd.DataFrame([c for c in S['closed'] if c['kind'] == 'intense']); print('INTENSE trades:'); print(it[['sig_d', 'entry', 'exit', 'r', 'why']].to_string(index=False))
print('buy msgs', sum(m['kind'] == 'buy' for m in msgs), 'sell msgs', sum(m['kind'] == 'sell' for m in msgs), 'stops', sum(m.get('why') == 'stop' for m in msgs))
st = live[live.why == 'stop'] if 'why' in live else live.iloc[:0]; print('stopped trades', len(st), 'avg', round(st.r.mean(), 2), 'worst trade overall', live.r.min())
import json; json.dump(S, open('replay_state.json','w'), default=float)
ok = len(a ^ b) == 0; print('RESULT:', 'PASS' if ok else 'FAIL'); sys.exit(0 if ok else 1)
