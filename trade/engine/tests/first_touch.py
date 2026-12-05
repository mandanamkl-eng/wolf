import sys; sys.path.insert(0,'/home/claude/wt')
import numpy as np, pandas as pd, elcaro, fm, json, warnings; warnings.filterwarnings('ignore')
coins=sys.argv[1].split(',')
out={}
for s in coins:
    m=elcaro.bnk(s,'15m',36000)  # ~1 year
    h4=m.resample('4h').agg(elcaro.AG).dropna(); C=h4['Close'].values
    vol=elcaro.vol_of(h4['Close']).values; sg=pd.Series(vol).rolling(100,min_periods=50).std(ddof=0).values; z=vol/sg
    st,d=elcaro.trail(C,h4['High'].values,h4['Low'].values)
    rows=[]; mids=[]
    idx=m.index; hi=m['High'].values; lo=m['Low'].values; cl=m['Close'].values
    pos=np.searchsorted(idx.values, h4.index.values)
    for t in range(150,len(h4)-1):
        r=np.diff(np.log(C[t-40:t+1])); s4=np.std(r); b=C[t]
        a0=pos[t+1]; a1=pos[t+2] if t+2<len(pos) else len(m)
        for k,lab in ((0.5,'1'),(1.0,'2')):
            R=b*np.exp(k*s4); S=b*np.exp(-k*s4); first=None
            for j in range(a0,a1):
                hr=hi[j]>=R; hs=lo[j]<=S
                if hr and hs: first='both';break
                if hr: first='R';break
                if hs: first='S';break
                if lab=='1' and j<a1-1: mids.append(((cl[j]-S)/(R-S), None, s, t, j))
            rows.append(dict(t=t,k=lab,first=first,zup=bool(vol[t]>vol[t-1]),z=z[t],tr=int(d[t]),prev=int(np.sign(C[t]-C[t-1])),ret6=np.sign(C[t]-C[t-6])))
    df=pd.DataFrame(rows); out[s]=df
    # mid-candle calibration (level 1): resolve each mid point's eventual first touch
    df.to_pickle(f'/tmp/claude-0/first_{s}.pkl')
    # mids
    mm=[]
    for u,_,_,t,j in mids:
        b=C[t]; r=np.diff(np.log(C[t-40:t+1])); s4=np.std(r); R=b*np.exp(0.5*s4); S=b*np.exp(-0.5*s4); a1=pos[t+2] if t+2<len(pos) else len(m); f=None
        for q in range(j+1,a1):
            hr=hi[q]>=R; hs=lo[q]<=S
            if hr and hs: f='both';break
            if hr: f='R';break
            if hs: f='S';break
        mm.append((u,f))
    pd.DataFrame(mm,columns=['u','f']).to_pickle(f'/tmp/claude-0/mid_{s}.pkl')
    print(s,len(h4),flush=True)
