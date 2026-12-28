import numpy as np,pandas as pd,data,json,sys
COST=.001
w=data.world(); us=data.total_return(data.read('_GSPC','close'),.04,.0025)['1927':'1979']; jp=data.total_return(data.read('_N225','close'),.01,.0025)['1985':]
S={'CHOICE':w['1972':'2006'],'JUDGE':w['2007':'2026'],'US':us,'JAPAN':jp,'WORLD':w}
CA={k:data.cash_index(s.index,irx=(k!='JAPAN')) for k,s in S.items()}
TS=(1,2,3,5,10);GS=(.01,.03,.05,.1,.2,.5,1.);LS=(.05,.1,.2,.3,.5)
RULES={'BANK':(lambda L:0,0,0),'HOLD':(lambda L:1,0,0),'R1':(lambda L:1,1,0),'R2':(lambda L:1,1,1),'R3':(lambda L:min(1,L/.25),1,1),'R4':(lambda L:min(1,L/.5),1,0),'R5':(lambda L:min(1,L/.5),1,1)}
def starts(s,T):
    m=s.index.to_period('M'); f=np.where(np.r_[True,m[1:]!=m[:-1]])[0]; e=s.index.searchsorted(s.index[f]+pd.DateOffset(years=T)); return [(a,b) for a,b in zip(f,e) if b<len(s)]
def paths(name,T):
    s=S[name].values;c=CA[name]; return [(s[a:b+1]/s[a],c[a:b+1]/c[a]) for a,b in starts(S[name],T)]
def one(f,c,wt,G,L,goal,floor,lag=1):
    """-> end, goal reached (money in hand after the sale cost), day sold, reason"""
    V=wt*(1-COST)*f+(1-wt)*c; n=len(f)-1; net=V-COST*wt*f
    hit=net>=1+G-1e-12 if goal else np.zeros(n+1,bool); fl=net<=1-L if floor else np.zeros(n+1,bool)
    x=hit|fl; i=int(np.argmax(x)) if x.any() else n
    if x.any() and i+lag<=n:
        j=i+lag; end=net[j]*c[n]/c[j]; return end,(bool(hit[i]) and net[j]>=1+G-.005) or end>=1+G,j,('goal' if hit[i] else 'floor')
    return net[n],net[n]>=1+G,n,'date'
def cell(P,r,G,L,lag=1):
    wf,g,fl=RULES[r]; o=[one(f,c,wf(L),G,L,g,fl,lag) for f,c in P]; e=np.array([x[0] for x in o]); h=np.array([x[1] for x in o]); d=np.array([x[2] for x in o])
    return dict(n=len(o),hit=100*h.mean(),mean=e.mean(),med=float(np.median(e)),worst=e.min(),below=100*(e<1).mean(),breach=100*(e<1-L-.01).mean(),days=float(np.median(d[h])) if h.any() else None)
if __name__=='__main__':
    lag=int(sys.argv[1]) if len(sys.argv)>1 else 1; R={}
    for n in S:
        for T in TS:
            P=paths(n,T)
            for r in RULES:
                for G in GS:
                    for L in LS: R[f'{n}|{T}|{r}|{G}|{L}']=cell(P,r,G,L,lag)
    json.dump(R,open(f'grid{lag}.json','w'))
    for n in S:
        print(n)
        for r in RULES:
            v=[R[f'{n}|{T}|{r}|{G}|{L}'] for T in TS for G in GS for L in LS]; m=lambda k:np.mean([x[k] for x in v])
            print(f"  {r:5s} goal {m('hit'):5.1f} end {m('mean'):.3f} below start {m('below'):4.1f} breach {m('breach'):4.1f} (max cell {max(x['breach'] for x in v):.1f}) worst {min(x['worst'] for x in v):.2f}")
