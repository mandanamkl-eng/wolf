import sys,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore')
from eng import prep,sim,vz
tf=sys.argv[1]; zb=float(sys.argv[2]); zs=float(sys.argv[3])
AG={'Open':'first','High':'max','Low':'min','Close':'last'};off='9h30min'
if tf=='30m':
    S={k:d.resample('30min',origin='start_day',offset=off).agg(AG).dropna() for k,d in pd.read_pickle('st15.pkl').items()};HT='4h'
else:
    S={k:d.resample('4h',origin='start_day',offset=off).agg(AG).dropna() for k,d in pd.read_pickle('st1h.pkl').items()};HT='1D'
spy=S['SPY'];sv,sz=vz(spy['Close'].values);SPZ=pd.Series(sz,spy.index);SPU=pd.Series(sv>np.roll(sv,1),spy.index)
qe=spy['Close'].ewm(span=50).mean();SPT=pd.Series(spy['Close'].values>qe.values,spy.index)
rows=[]
for k,df in S.items():
    if k in('SPY','QQQ','IWM','SMH') or len(df)<300: continue
    d=prep(df,HT,'0h' if HT=='1D' else off)
    g=df.resample(HT,origin='start_day',offset='0h' if HT=='1D' else off).agg({'Close':'last'}).dropna();hv,hz=vz(g['Close'].values)
    HZ=pd.Series(hz,g.index).shift(1).reindex(df.index,method='ffill').values
    r,b,ii=sim(d['O'],d['H'],d['L'],d['C'],d['v'],d['z'],d['bd'],d['hu'],0,zb,zs,0,0.0,0.0,{'30m':16,'4h':30}[tf],0.001)
    C=d['C'];e200=pd.Series(C).ewm(span=200).mean().values;rng=pd.Series(d['H']-d['L']).rolling(20).mean().values/C
    for x,bb,i in zip(r,b,ii):
        t=d['t'][i]
        rows.append(dict(sym=k,t=t,r=x,bars=bb,zdep=d['z'][i-1],hu=bool(d['hu'][i]),hz=HZ[i],div=bool(d['bd'][max(0,i-3):i+1].any()),
            trend=C[i]>e200[i],vol=rng[i],ret20=C[i]/C[i-20]-1,hour=t.hour+t.minute/60,dow=t.dayofweek,
            spz=SPZ.asof(t),spu=bool(SPU.asof(t)),spt=bool(SPT.asof(t))))
T=pd.DataFrame(rows);mid=T.t.astype('int64').quantile(.5);T['oos']=T.t.astype('int64')>=mid
T.to_pickle(f'tr_{tf}.pkl')
def show(name,m):
    for v in sorted(m.dropna().unique()):
        s=T[m==v];a=s[~s.oos].r;b=s[s.oos].r
        print(f'{name:10s} {str(v):12s} nIS {len(a):5d} {100*a.mean():+.2f}% win {100*(a>0).mean():.0f}%  | nOOS {len(b):5d} {100*b.mean():+.2f}% win {100*(b>0).mean():.0f}%')
print('ALL',len(T),f"{100*T.r.mean():+.2f}%")
show('htf_up',T.hu);show('htf_z',pd.cut(T.hz,[-9,-2,-1,0,1,2,9]));show('div',T['div']);show('trend200',T.trend);show('vol',pd.qcut(T.vol,4));show('ret20',pd.qcut(T.ret20,4))
show('hour',pd.cut(T.hour,[0,10.5,12,14,15,16.5]));show('dow',T.dow);show('spy_up',T.spu);show('spy_z',pd.cut(T.spz,[-9,-2,-1,0,1,9]));show('spy>ema50',T.spt);show('depth',pd.cut(T.zdep,[-9,-3,-2.5,-2]))
