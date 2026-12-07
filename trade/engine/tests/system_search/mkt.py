# add the market filter: trade only when SPY closed above its 200-day EMA (checked on the same signal day)
import glob, numpy as np, pandas as pd, bt, warnings; warnings.filterwarnings('ignore')
D0=pd.read_pickle('d/b1900.pkl'); spy=D0['SPY'].dropna(subset=['Close'])
se=pd.Series(spy['Close'].values,index=spy.index); sreg=(se>se.ewm(span=200,adjust=False).mean())
RULES=['BL_ML20_RSI30','ML15_DN','ML20','ML15','BL_ML10_RSI35_UP','BASE']
acc={}
for f in sorted(glob.glob('d/b*.pkl')):
    D=pd.read_pickle(f)
    for s in D.columns.get_level_values(0).unique():
        if s.startswith('^') or s in ('SPY','QQQ'): continue
        df=D[s]; d=bt.prep(df)
        if d is None: continue
        reg=sreg.reindex(pd.DatetimeIndex(d['t'])).ffill().fillna(False).values
        E=bt.entries(d); yr=d['t'].astype('datetime64[Y]').astype(int)+1970; X=d['r14']>70
        for name in RULES:
            idx=E[name]
            idx=idx[reg[idx]].astype(np.int64)
            if not len(idx): continue
            R,B,T=bt.sim(d['O'],d['H'],d['L'],d['C'],d['A'],idx,99.0,4.0,60,1,X)
            y=yr[idx[:len(R)]]
            a=acc.setdefault(name,{})
            for yy,r,b_ in zip(y,R,B):
                q=a.setdefault(int(yy),[0,0,0.0,0.0]); q[0]+=1; q[1]+=r>0; q[2]+=r; q[3]+=b_
    print(f,flush=True)
rows=[]
for name,a in acc.items():
    for yy,(n,w,s_,b_) in a.items(): rows.append((name,yy,n,100*w/n,100*s_/n,b_/n))
pd.DataFrame(rows,columns=['rule','year','n','win','avg','hold']).to_pickle('yearly_mkt.pkl')
print('done')
