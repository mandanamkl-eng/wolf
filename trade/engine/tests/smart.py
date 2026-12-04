import sys,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore')
from eng import prep,sim,vz
AG={'Open':'first','High':'max','Low':'min','Close':'last'};off='9h30min'
def run(tf,zb,zs,mz,stops,fks,maxb):
    if tf=='30m': S={k:d.resample('30min',origin='start_day',offset=off).agg(AG).dropna() for k,d in pd.read_pickle('st15.pkl').items()}
    else: S={k:d.resample('4h',origin='start_day',offset=off).agg(AG).dropna() for k,d in pd.read_pickle('st1h.pkl').items()}
    spy=S['SPY'];_,sz=vz(spy['Close'].values);SPZ=pd.Series(sz,spy.index)
    D=[]
    for k,df in S.items():
        if k in('SPY','QQQ','IWM','SMH') or len(df)<300: continue
        d=prep(df);v,z=d['v'],d['z'];n=len(v)
        tu=np.zeros(n,bool);tu[2:]=(v[2:]>v[1:-1])&(v[1:-1]<=v[:-2])
        zp=np.r_[np.nan,z[:-1]];m=SPZ.reindex(df.index,method='ffill').values
        d['bd']=(tu&(zp<=zb)&(m<=mz));d['k']=k;D.append(d)
    allt=np.concatenate([d['t'].asi8 for d in D]);mid=np.quantile(allt,.5)
    for st in stops:
        for fk in fks:
            R=[];O=[];B=[]
            for d in D:
                r,b,i=sim(d['O'],d['H'],d['L'],d['C'],d['v'],d['z'],d['bd'],d['hu'],1,99.0,zs,fk,st,0.0,maxb,0.001)
                R+=list(r);B+=list(b);O+=list(d['t'].asi8[i]>=mid)
            R=np.array(R);O=np.array(O,bool);a,b_=R[~O],R[O]
            print(f'{tf} stock z<={zb} market z<={mz} sell>={zs} stop {st} fail {fk}: n {len(R)} | IS {100*a.mean():+.2f}% win {100*(a>0).mean():.0f}% | OOS {100*b_.mean():+.2f}% win {100*(b_>0).mean():.0f}% | hold {np.mean(B):.1f} bars | worst {100*R.min():.0f}%',flush=True)
if sys.argv[1]=='4h':
    run('4h',-2,1.5,-1.5,[0,0.08,0.12,0.15,0.2],[0],30); run('4h',-2,1.5,-1.5,[0],[2,4,8],30); run('4h',-2,0.5,-1.5,[0],[0],30); run('4h',-1.5,1.5,-1.5,[0],[0],30); run('4h',-2,1.5,-1,[0.15],[0],30)
else:
    for mz in [99,0,-1,-1.5]: run('30m',-1.5,0.5,mz,[0],[0],16)
    run('30m',-2,0.5,-1,[0,0.02,0.03],[0,2,4],16); run('30m',-1.5,0.5,-1,[0],[0],8)
