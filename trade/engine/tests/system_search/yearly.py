# per-year stability of the leading rules (exit: sell when RSI(14) > 70, stop 4*ATR, max 60 days)
import glob, numpy as np, pandas as pd, bt, warnings; warnings.filterwarnings('ignore')
RULES=['BL_ML20_RSI30','ML15_DN','ML20','ML15','BL_ML10_RSI35_UP','BASE','RSI2_10_T200','X921_T50']
acc={}
for f in sorted(glob.glob('d/b*.pkl')):
    D=pd.read_pickle(f)
    for s in D.columns.get_level_values(0).unique():
        if s.startswith('^') or s in ('SPY','QQQ'): continue
        d=bt.prep(D[s])
        if d is None: continue
        E=bt.entries(d); yr=d['t'].astype('datetime64[Y]').astype(int)+1970
        X=d['r14']>70
        for name in RULES:
            idx=E[name].astype(np.int64)
            if not len(idx): continue
            R,B,T=bt.sim(d['O'],d['H'],d['L'],d['C'],d['A'],idx,99.0,4.0,60,1,X)
            y=yr[idx[:len(R)]]
            a=acc.setdefault(name,{})
            for yy,r in zip(y,R):
                q=a.setdefault(int(yy),[0,0,0.0]); q[0]+=1; q[1]+=r>0; q[2]+=r
    print(f,flush=True)
rows=[]
for name,a in acc.items():
    for yy,(n,w,s_) in a.items(): rows.append((name,yy,n,100*w/n,100*s_/n))
pd.DataFrame(rows,columns=['rule','year','n','win','avg']).to_pickle('yearly.pkl')
print('done')
