import sys; sys.path.insert(0,'/home/claude/wt')
import numpy as np, pandas as pd, elcaro, yfinance as yf, warnings; warnings.filterwarnings('ignore')
def ph(c):
    c=pd.Series(c); v=elcaro.vol_of(c).values; C=c.values; lr=np.diff(np.log(C)); up=[];dn=[]
    d=np.sign(np.diff(v)); t0=None
    for i in range(160,len(d)):
        if d[i]!=d[i-1] and d[i]!=0:
            if t0 is not None:
                a,b=t0,i; n=b-a
                if n>=1:
                    s=np.std(lr[a-41:a-1]); r=np.log(C[b]/C[a])/(s*np.sqrt(n)); (up if d[a]>0 else dn).append((r,n))
            t0=i   # index i: v[i+1] vs v[i] changed direction -> turn at bar i
    return up,dn
res={}
def add(k,c):
    u,d=ph(c); res.setdefault(k,[[],[]]); res[k][0]+=u; res[k][1]+=d
for s in ['BTC-USD','ETH-USD','SOL-USD','XRP-USD','DOGE-USD']:
    for iv,n in (('1h',6000),('4h',5000),('1d',2500)): add('cr '+iv, elcaro.bnk(s,iv,n)['Close'].values)
for s in ['AMD','NVDA','MU','SPY','TSLA','AAPL','INTC','GOOGL']:
    t=yf.Ticker(s); h1=t.history(start=(pd.Timestamp.now('UTC')-pd.Timedelta(days=700)).strftime('%Y-%m-%d'),interval='1h',auto_adjust=True)
    add('st 1h',h1['Close'].dropna().values); add('st 4h',h1.resample('4h',origin='start_day',offset='9h30min').agg(elcaro.AG).dropna()['Close'].values)
    add('st 1d',t.history(period='10y',interval='1d',auto_adjust=True)['Close'].dropna().values)
for k,(u,d) in res.items():
    ur=np.array([x[0] for x in u]); dr=np.array([x[0] for x in d])
    print(k,'up n',len(ur),'median',round(np.median(ur),2),'mean',round(ur.mean(),2),'pos%',round(100*(ur>0).mean()),'| dn n',len(dr),'median',round(np.median(dr),2),'mean',round(dr.mean(),2),'neg%',round(100*(dr<0).mean()))
