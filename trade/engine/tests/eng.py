import numpy as np, pandas as pd, numba as nb, warnings; warnings.filterwarnings('ignore')
K=np.load('/tmp/claude-0/K.npy')
def vz(c):
    d=np.diff(c,prepend=c[0]); v=np.convolve(d,K)[:len(d)]; v[:50]=np.nan
    s=pd.Series(v).rolling(100).std(ddof=0).values; return v, v/s
def bulldiv(v,L):
    # regular bullish divergence (Elcaro white x): pivot low j (confirmed at j+1), VOL higher low, price lower low vs previous pivot low within 60 bars
    n=len(v); f=np.zeros(n,np.bool_); pl=-1
    for j in range(51,n-1):
        if v[j]<v[j-1] and v[j]<v[j+1]:
            if pl>=0 and j-pl<=61 and v[j]>v[pl] and L[j]<L[pl]: f[j+1]=True
            pl=j
    return f
def prep(df, htf_rule=None, htf_off='0h'):
    df=df.dropna(); O,H,L,C=[df[k].values.astype(float) for k in ('Open','High','Low','Close')]
    v,z=vz(C); bd=bulldiv(v,L)
    hu=np.ones(len(C),np.bool_)
    if htf_rule:
        g=df.resample(htf_rule,origin='start_day',offset=htf_off).agg({'Close':'last'}).dropna()
        hv,_=vz(g['Close'].values); up=pd.Series(hv>np.roll(hv,1),index=g.index)
        # value known only after the higher bar closes: shift by one higher bar, forward-fill onto lower bars
        hu=up.shift(1).reindex(df.index,method='ffill').fillna(False).values.astype(np.bool_)
    return dict(O=O,H=H,L=L,C=C,v=v,z=z,bd=bd,hu=hu,t=df.index)
@nb.njit(cache=True)
def sim(O,H,L,C,v,z,bd,hu,mode,zb,zs,failk,stop,tgt,maxb,cost):
    n=len(C); R=[]; B=[]; I=[]; i=120
    while i<n-2:
        tu=v[i]>v[i-1] and v[i-1]<=v[i-2]
        ok=False
        if mode==0: ok=tu and z[i-1]<=zb
        elif mode==1: ok=bd[i] and z[i]<=zb
        elif mode==2: ok=tu and z[i-1]<=zb and hu[i]
        elif mode==3: ok=bd[i] and z[i]<=zb and hu[i]
        if not ok: i+=1; continue
        e=O[i+1]; r=0.0; q=i+1; done=False
        while q<n-1:
            if stop>0 and L[q]<=e*(1-stop): r=min(O[q],e*(1-stop))/e-1 if q>i+1 else -stop; done=True; break
            if tgt>0 and H[q]>=e*(1+tgt): r=max(O[q],e*(1+tgt))/e-1 if q>i+1 else tgt; done=True; break
            td=v[q]<v[q-1] and v[q-1]>=v[q-2]
            ex=(td and z[q-1]>=zs) or (failk>0 and q-(i+1)==failk-1 and C[q]<e) or (q-(i+1)>=maxb-1)
            if ex: r=O[q+1]/e-1; q=q+1; done=True; break
            q+=1
        if not done: break
        R.append(r-cost); B.append(q-i-1); I.append(i); i=q+1
    return np.array(R),np.array(B),np.array(I)
