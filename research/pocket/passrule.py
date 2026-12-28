"""The pass rule of PREREG again, historical bank rates, money in hand, on PREREG's own grid, with size limit/60% and the 2% margin."""
import numpy as np,data
from pk import S,CA,TS,GS,LS,COST,paths
from table2 import S as S2
CA['KRONER']=CA['JUDGE']
for n in('CHOICE','JUDGE','KRONER','US','JAPAN'):
    H=[];B=[];br=0
    for T in TS:
        P=paths(n,T)
        for G in GS:
            B+=[np.mean([c[-1]>=1+G for f,c in P])*100]*5
            for L in LS:
                w=L/.6;x=[];e=[]
                for f,c in P:
                    v=w*(1-COST)**2*f+(1-w)*c;h=v>=1+G+.02*w;N=len(v)-1
                    if h.any(): j=min(int(np.argmax(h))+1,N);x.append(v[j]>=1+G);e.append(v[j]*c[N]/c[j])
                    else:x.append(v[N]>=1+G);e.append(v[N])
                H.append(100*np.mean(x));br=max(br,100*np.mean(np.array(e)<1-L-.01))
    print(n,'pot %.1f bank %.1f worst cell past the limit %.1f'%(np.mean(H),np.mean(B),br))
