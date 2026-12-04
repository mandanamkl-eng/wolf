# baseline: buy at a random bar (next open), hold H bars, sell at open. Edge of a rule = rule mean - baseline with the same hold.
import sys,numpy as np,pandas as pd
HS=sys.argv[3]; exec(open('run.py').read().split("D=[d for d")[0])
D=[d for d in load() if len(d['C'])>300]
allt=np.concatenate([d['t'].asi8 for d in D]); mid=np.quantile(allt,0.5)
for H in map(int,HS.split(',')):
    a=[];b=[]
    for d in D:
        O=d['O'];n=len(O);i=np.arange(120,n-H-1);r=O[i+1+H]/O[i+1]-1;m=d['t'].asi8[i]>=mid;a.append(r[~m]);b.append(r[m])
    a=np.concatenate(a);b=np.concatenate(b);print(cls,tf,'hold',H,'bars  baseline mean IS %.3f%% OOS %.3f%%  win IS %.0f%% OOS %.0f%%'%(100*a.mean(),100*b.mean(),100*(a>0).mean(),100*(b>0).mean()))
