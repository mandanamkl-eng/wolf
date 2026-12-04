import numpy as np, pandas as pd, itertools, json, sys, time
from eng import prep, sim
cls, tf = sys.argv[1], sys.argv[2]
AG={'Open':'first','High':'max','Low':'min','Close':'last'}
def load():
    if cls=='st':
        off='9h30min'
        if tf in('15m','30m'):
            S=pd.read_pickle('st15.pkl')
            return [prep(d if tf=='15m' else d.resample('30min',origin='start_day',offset=off).agg(AG).dropna(), '1h' if tf=='15m' else '4h', off) for d in S.values()]
        S=pd.read_pickle('st1h.pkl')
        if tf=='1h': return [prep(d,'4h',off) for d in S.values()]
        if tf=='4h': return [prep(d.resample('4h',origin='start_day',offset=off).agg(AG).dropna(),'1D','0h') for d in S.values()]
        if tf=='1d': return [prep(d.resample('1D').agg(AG).dropna(),'W-FRI') for d in S.values()]
    else:
        if tf=='15m': return [prep(d,'1h') for d in pd.read_pickle('cr15.pkl').values()]
        S=pd.read_pickle('cr1h.pkl')
        if tf=='1h': return [prep(d,'4h') for d in S.values()]
        if tf=='4h': return [prep(d.resample('4h').agg(AG).dropna(),'1D') for d in S.values()]
        if tf=='1d': return [prep(d.resample('1D').agg(AG).dropna(),'W-MON') for d in S.values()]
D=[d for d in load() if len(d['C'])>300]
sc={'15m':1,'30m':1.3,'1h':1.6,'4h':3,'1d':5}[tf]*(2 if cls=='cr' else 1)
STOP=[0,round(0.015*sc,3),round(0.03*sc,3)]; TGT=[0,round(0.01*sc,3),round(0.02*sc,3)]
MAXB={'15m':32,'30m':16,'1h':24,'4h':30,'1d':30}[tf]; HRS={'15m':.25,'30m':.5,'1h':1,'4h':4,'1d':24}[tf]
COSTS=[0.001] if cls=='st' else [0.02,0.002]
allt=np.concatenate([d['t'].asi8 for d in D]); mid=np.quantile(allt,0.5)
for d in D: d['oos']=d['t'].asi8>=mid
grid=list(itertools.product([0,1,2,3],[99,0,-1,-1.5,-2,-2.5],[-99,0,0.5,1,1.5],[0,2,4,8],STOP,TGT))
rows=[]; t0=time.time()
for mode,zb,zs,fk,st,tg in grid:
    if mode in(1,3) and zb<-1.5: continue
    R=[];B=[];O=[]
    for d in D:
        r,b,i=sim(d['O'],d['H'],d['L'],d['C'],d['v'],d['z'],d['bd'],d['hu'],mode,zb,zs,fk,st,tg,MAXB,0.0)
        if len(r): R.append(r);B.append(b);O.append(d['oos'][i])
    if not R: continue
    R=np.concatenate(R);B=np.concatenate(B);O=np.concatenate(O)
    for cost in COSTS:
        x=R-cost; a,b_=x[~O],x[O]
        if len(a)<50 or len(b_)<50: continue
        rows.append(dict(mode=mode,zb=zb,zs=zs,fk=fk,stop=st,tgt=tg,cost=cost,n=len(x),nIS=len(a),nOOS=len(b_),winIS=round(100*(a>0).mean(),1),meanIS=round(100*a.mean(),3),
            winOOS=round(100*(b_>0).mean(),1),meanOOS=round(100*b_.mean(),3),win=round(100*(x>0).mean(),1),mean=round(100*x.mean(),3),hold_h=round(B.mean()*HRS,1),medhold_h=round(np.median(B)*HRS,1)))
df=pd.DataFrame(rows); df.to_csv(f'res_{cls}_{tf}.csv',index=False)
print(cls,tf,'symbols',len(D),'combos',len(df),'sec',round(time.time()-t0))
for cost in COSTS:
    q=df[(df.cost==cost)&(df.nIS>=500)].sort_values('meanIS',ascending=False).head(8)
    print(f'-- cost {cost*100}% · best by first half, checked on second half'); print(q[['mode','zb','zs','fk','stop','tgt','n','winIS','meanIS','winOOS','meanOOS','hold_h']].to_string(index=False))
