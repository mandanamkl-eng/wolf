# Baseline for the chance card: share of days on which the close 10 trading days later is higher. Daily Yahoo closes (adjusted as downloaded), 2010-01-01 to the newest day.
import pickle,pandas as pd,numpy as np,json,sys
d=pickle.load(open(sys.argv[1],'rb')); keys=list(d)
def run(names):
    up=tot=0; H=[[0,0],[0,0]]; n=0
    for t in names:
        c=d[t]['Close'].dropna(); c=c[c.index>='2010-01-01']
        if len(c)<300: continue
        n+=1; f=(c.shift(-10)>c)[:-10]; idx=f.index
        mid=pd.Timestamp('2018-07-01'); a=f[idx<mid]; b=f[idx>=mid]
        H[0][0]+=int(a.sum()); H[0][1]+=len(a); H[1][0]+=int(b.sum()); H[1][1]+=len(b)
    tot=H[0][1]+H[1][1]; up=H[0][0]+H[1][0]
    return dict(stocks=n,cases=tot,all=round(100*up/tot,1),first=round(100*H[0][0]/H[0][1],1),second=round(100*H[1][0]/H[1][1],1))
out={'first 91 of the list':run(keys[:91]),'first 200':run(keys[:200]),'all':run(keys)}
print(json.dumps(out,indent=1)); json.dump(dict(what='share of days with a higher close 10 trading days later, 2010-2026, halves split at 2018-07-01',first91=keys[:91],res=out),open(sys.argv[2],'w'),indent=1)
