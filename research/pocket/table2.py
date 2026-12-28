"""AFTER the independent check (28 Dec 2026). Changes, all to the careful side:
reached = the sale itself gave the goal (no slack); broken prints removed; kroner 2007-26 added; size = loss limit / 60% so the limit also holds on the way;
sale line = goal + a margin on the fund part, margin picked on CHOICE only (python3 table2.py pick)."""
import numpy as np,json,sys
from multiprocessing import Pool
import data
from pk import S,TS,COST,starts
w=S['WORLD'];S['KRONER']=w['2007':]*data.on(data.read('NOK_X','close'),w['2007':].index)
FALL=.6;LS=(.05,.1,.2,.3,.5);RT=(0,.02,.03,.04);G=(.01,.02,.03,.05,.1,.15,.2,.3,.5,.75,1.);HALF=('CHOICE','JUDGE','KRONER')
def series(n,T,every=0):
    s=S[n].values;d=S[n].index
    st=starts(S[n],T)
    if every: import pandas as pd;a=np.arange(0,len(s),every);e=d.searchsorted(d[a]+pd.DateOffset(years=T));st=[(x,y) for x,y in zip(a,e) if y<len(s)]
    return [(s[a:b+1]/s[a],(d[a:b+1]-d[a]).days.values/365.25) for a,b in st]
def run(P,w,rt,g,m):
    o=[]
    for f,y in P:
        net=w*(1-COST)**2*f+(1-w)*(1+rt)**y;N=len(net)-1
        if g is not None:
            h=net>=1+g+m*w
            if h.any():
                i=int(np.argmax(h));j=min(i+1,N);o.append((net[j]*(1+rt)**(y[N]-y[j]),net[j]>=1+g-1e-9,y[j],net[:j+1].min()));continue
        o.append((net[N],g is not None and net[N]>=1+g-1e-9,y[N],net.min()))
    a=np.array(o,float);return a[:,0],a[:,1]>0,a[:,2],a[:,3].min()
def pick(T):
    R={};
    for n in HALF:
        P=series(n,T)
        for m in(0,.005,.01,.02,.03):
            v=[run(P,L/FALL,.03,g,m) for L in LS for g in G]; R[f'{n}|{m}']=[100*np.mean([x[1].mean() for x in v]),100*np.mean([x[1].mean() for x in v[::len(G)]])]
    return R
def table(T,M):
    out={'goal':{},'hold':{}};P={n:series(n,T) for n in S}
    for L in LS:
        for rt in RT:
            k=f'{T}|{round(L*100)}|{round(rt*100)}';H={n:run(P[n],L/FALL,rt,None,0) for n in S};e=H['WORLD'][0]
            real=lambda R,i:min(R['WORLD'][i].min(),R['KRONER'][i].min()); hard=lambda R:min(R[n][0].min() for n in('US','JAPAN'));dn=lambda x:float(np.floor(x*1000)/1000)
            out['hold'][k]=[dn(min(np.median(e),np.median(H['KRONER'][0]))),dn(real(H,0)),int(np.ceil(100*max((H[n][0]<1).mean() for n in HALF))),dn(real(H,3)),dn(hard(H))]
            for g in G:
                R={n:run(P[n],L/FALL,rt,g,M) for n in S};d=R['WORLD'][2][R['WORLD'][1]]
                out['goal'][k+f'|{g:g}']=[int(min(100*R[n][1].mean() for n in HALF)),round(12*float(np.median(d)),1) if len(d) else 0,dn(real(R,0)),dn(real(R,3)),dn(hard(R)),int(np.ceil(100*max((R[n][0]<1).mean() for n in HALF)))]
    return out
def anyday(T):   # every 3rd trading day as start: does the limit hold at the date and on the way?
    r={}
    for n in('WORLD','KRONER'):
        P=series(n,T,3)
        for rt in(0,.03):
            for L in(.05,.2,.5): e,_,_,lo=run(P,L/FALL,rt,None,0);r[f'{n} {T}y rate{rt} limit{L}']=(round(1-e.min(),3),round(1-lo,3))
    return r
if __name__=='__main__':
    with Pool(4) as p:
        if sys.argv[1]=='pick':
            X=p.map(pick,TS)
            for k in X[0]: print(k,'all goals %.1f  1%%-goal %.1f'%tuple(np.mean([x[k] for x in X],0)))
        elif sys.argv[1]=='anyday':
            for x in p.map(anyday,TS): print(x)
        else:
            o={'goal':{},'hold':{}}
            for x in p.starmap(table,[(T,float(sys.argv[2])) for T in TS]): o['goal'].update(x['goal']);o['hold'].update(x['hold'])
            json.dump(o,open('table2.json','w'))
