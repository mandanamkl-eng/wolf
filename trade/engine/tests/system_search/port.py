# portfolio simulation: collect every trade with real dates, then run an account:
# 10 slots, 10% of equity per trade, trades taken in date order when a slot is free. Costs 0.1%/side already in ret.
import glob, numpy as np, pandas as pd, bt, warnings; warnings.filterwarnings('ignore')
RULES=['BL_ML20_RSI30','ML15_DN','ML20','ML15','BL_ML10_RSI35_UP','BL_ML15_RSI40_UP']
TR={r:[] for r in RULES}
for f in sorted(glob.glob('d/b*.pkl')):
    D=pd.read_pickle(f)
    for s in D.columns.get_level_values(0).unique():
        if s.startswith('^') or s in ('SPY','QQQ'): continue
        d=bt.prep(D[s])
        if d is None: continue
        E=bt.entries(d); X=d['r14']>70
        for name in RULES:
            idx=E[name].astype(np.int64)
            if not len(idx): continue
            R,B,T=bt.sim(d['O'],d['H'],d['L'],d['C'],d['A'],idx,99.0,4.0,60,1,X)
            t=d['t']
            for q in range(len(R)):
                i=idx[q]; TR[name].append((t[min(i+1,len(t)-1)], t[min(i+1+int(B[q]),len(t)-1)], R[q], s))
    print(f,flush=True)
out={}
for name,trs in TR.items():
    trs.sort(key=lambda x:x[0]); eq=1.0; slots=[]; used=0; curve=[]; taken=0
    import collections
    for e0,e1,r,s in trs:
        slots=[x for x in slots if x>e0]
        if len(slots)<10:
            slots.append(e1); eq*=(1+0.10*r); taken+=1; curve.append((e0,eq))
    c=pd.Series([x[1] for x in curve],index=pd.DatetimeIndex([x[0] for x in curve]))
    yr=c.resample('YE').last(); dd=(c/c.cummax()-1).min()
    out[name]=(taken,len(trs),eq,dd,yr)
    print(name,'taken',taken,'of',len(trs),'final equity x',round(eq,2),'maxDD',round(100*dd,1),'%',flush=True)
    print((yr.pct_change().dropna()*100).round(1).to_dict(),flush=True)
pd.to_pickle(out,'port.pkl')
