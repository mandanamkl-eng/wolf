# How long did the tested Trend 4h trades last? Same walk as stop4hb_backtest.py (20% stop, entry at the next open), recording candles and calendar days per trade.
import sys,pickle,json,numpy as np,pandas as pd
sys.path.insert(0,'/home/user/wolf/trade/engine'); import elcaro
vol_of=elcaro.vol_of; H=pickle.load(open(sys.argv[1],'rb')); stop=0.20; R=[]
for sym,h1 in H.items():
    try:
        h1=h1.copy(); h1.index=h1.index.tz_convert('America/New_York') if h1.index.tz is not None else h1.index.tz_localize('America/New_York')
        h4=h1.resample('4h',origin='start_day',offset='9h30min').agg({'Open':'first','High':'max','Low':'min','Close':'last'}).dropna()
        if len(h4)<400: continue
        c=h4['Close'];P=c.values;L=h4['Low'].values;O=h4['Open'].values;n=len(P);v=vol_of(c).values;sd=pd.Series(v).rolling(100).std(ddof=0).values;z=v/sd;ins=False;ix=c.index
        for i in range(160,n-1):
            tu=v[i]>v[i-1] and v[i-1]<=v[i-2]; td=v[i]<v[i-1] and v[i-1]>=v[i-2]
            if ins:
                if i<eb: continue
                why='stop' if L[i]<=e*(1-stop) else 'sell' if (td and z[i-1]>=1.5) else 'time' if i-eb>=30 else None
                if why:
                    j=i if why=='stop' else i+1
                    R.append((j-eb,(ix[min(j,n-1)]-ix[eb]).total_seconds()/86400,why)); ins=False; continue
            if not ins and tu and z[i-1]<=-2.0: ins=True;e=O[i+1];eb=i+1
    except Exception as ex: print('skip',sym,ex)
b=np.array([r[0] for r in R]);d=np.array([r[1] for r in R]);w=pd.Series([r[2] for r in R]).value_counts(normalize=True).round(3).to_dict()
out=dict(rule='Trend 4h two stars (4hb), 20% stop, next open',trades=len(R),candles=dict(median=float(np.median(b)),p25=float(np.quantile(b,.25)),p75=float(np.quantile(b,.75)),max=int(b.max())),calendar_days=dict(median=round(float(np.median(d)),1),p25=round(float(np.quantile(d,.25)),1),p75=round(float(np.quantile(d,.75)),1),max=round(float(d.max()),1)),ended_by=w)
print(json.dumps(out,indent=1)); json.dump(out,open(sys.argv[2],'w'),indent=1)
