"""Do prices stop at R1 / S1 (mainSR: the nearest turning point of the last 100 candles)? 30 Dec 2026, owner: Growth & Decline must not differ much from R1 / S1.
Each line is compared with a made-up line at the same distance on the other side of the price. Only closes; every start uses only candles until then.
Result (78 names, 258,597 lines, 5m to 1W, 20 candles ahead): reached 56.5 of 100 (made-up line 56.8), ends beyond it 33.9 (34.0), five candles after the touch still beyond 62.4 (62.4); real minus made-up -0.3 to +0.1 points (95%).
So a line makes no price more certain. The page holds its prices to the lines only so that all parts of it agree.    python3 line_barrier_backtest.py <folder of candles>"""
import sys,concurrent.futures as cf,numpy as np,pandas as pd
import turn_size_walkforward as W
from line_price_backtest import sr
import os
d=sys.argv[1]
def run(s):
    cr=s.endswith('-USD');hx=W.load(d,s,'1hx');hx=hx[hx.index.minute==0] if cr else hx[(hx.index.hour>=4)&(hx.index.hour<20)&hx.index.minute.isin([0,30])]
    A=W.load(d,s,'1dmax');X={'5m':W.load(d,s,'5m'),'15m':W.load(d,s,'15m'),'1h':hx,'4h':hx.resample('4h',origin='start_day').last().dropna(),'1d':A,'1w':A.groupby(A.index.tz_localize(None).to_period('W')).tail(1)};o=[]
    for k,x in X.items():
        c=x.values.astype(float);l=np.log(c);N=len(c);H=20
        for i in range(100,N-H-1,max(5,(N-140)//400)):
            R,S=sr(c[:i+1]);sd=np.std(np.diff(l[i-60:i+1]))
            if not sd>0: continue
            for up,L in((1,R),(-1,S)):
                if not(np.isfinite(L) and L>0): continue
                D=abs(np.log(L)-l[i]);w=l[i+1:i+1+H]-l[i]
                if D>4.5*sd: continue
                # real line and its mirror; touched within 20 candles; where is the close 5 candles after the first touch; end beyond
                for real,g in((1,up),(0,-up)):
                    p=g*w;h=np.flatnonzero(p>=D);t=len(h)>0
                    a=np.nan
                    if t and h[0]+5<H: a=float(p[h[0]+5]>D)
                    o.append((s,cr,k,x.index[i].value//10**9//604800,up,real,g,D/sd,t,p[-1]>D,a))
    return o
if __name__=='__main__':
    S=sorted({f.split('_')[0] for f in os.listdir(d) if f.endswith('1hx.json')})
    with cf.ProcessPoolExecutor(4) as ex: T=pd.DataFrame([z for r in ex.map(run,S) for z in r],columns='s cr tf wk up real g D t e a'.split())
    print(len(S),'names',len(T)//2,'lines')
    def row(g): 
        r,m=g[g.real==1],g[g.real==0];return pd.Series(dict(n=len(r),touch=100*r.t.mean(),touch_mirror=100*m.t.mean(),ends_beyond=100*r.e.mean(),mirror=100*m.e.mean(),after_touch_beyond=100*r.a.mean(),after_mirror=100*m.a.mean()))
    print(T.groupby('up').apply(row).round(1).to_string());print(T.groupby('tf').apply(row).round(1).to_string());print(T.groupby('cr').apply(row).round(1).to_string());print(T.groupby(pd.cut(T.D,[0,1,2,3,4.5])).apply(row).round(1).to_string());a=row(T);print(a.round(2).to_dict())
    wk=T.groupby(['wk','real'])[['e','a']].mean().unstack().dropna();rng=np.random.default_rng(1);G=T.assign(e=T.e.astype(float)).groupby(['wk','real'])[['e','a']].agg(['sum','count']).unstack(fill_value=0);U=G.index
    for v in('e','a'):
        b=[]
        for _ in range(500):
            q=G.loc[rng.choice(U,len(U))];b.append(100*(q[v]['sum'][1].sum()/q[v]['count'][1].sum()-q[v]['sum'][0].sum()/q[v]['count'][0].sum()))
        print(v,'real minus mirror, 95%:',np.quantile(b,[.025,.975]).round(2))
