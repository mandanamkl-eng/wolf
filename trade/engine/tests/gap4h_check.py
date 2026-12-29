# Why the worst Trend 4h test trade lost 41% with a 20% stop (26 Dec 2026): lists the trades that lost more than the stop. 46 of 209 stopped trades opened below the stop. Run: python3 gap4h_check.py with /tmp/st/h1.pkl (dict symbol -> 1h OHLC, 730 days, Yahoo)
import sys,pickle,json,numpy as np,pandas as pd
sys.path.insert(0,'/home/user/wolf/trade/engine/tests');sys.path.insert(0,'/home/user/wolf/trade/engine')
import stop4hb_backtest as B
vol=B.vol_line();H=pickle.load(open('/tmp/st/h1.pkl','rb'));T=[]
for s,h in H.items():
    h=h.copy();h.index=h.index.tz_convert('America/New_York')
    h4=h.resample('4h',origin='start_day',offset='9h30min').agg({'Open':'first','High':'max','Low':'min','Close':'last'}).dropna()
    if len(h4)<400:continue
    c=h4['Close'];P=c.values;L=h4['Low'].values;O=h4['Open'].values;v=vol(c).values;z=v/pd.Series(v).rolling(100).std(ddof=0).values;ins=False
    for i in range(160,len(P)-1):
        tu=v[i]>v[i-1] and v[i-1]<=v[i-2];td=v[i]<v[i-1] and v[i-1]>=v[i-2]
        if ins:
            if i<eb:continue
            why='stop' if L[i]<=e*.8 else 'sell' if td and z[i-1]>=1.5 else 'time' if i-eb>=30 else None
            if why:
                px=min(O[i],e*.8) if why=='stop' else O[i+1]
                T.append(dict(s=s,entry=str(c.index[eb])[:16],e=e,exit=str(c.index[i])[:16],why=why,stop=e*.8,prev=P[i-1],open=O[i],px=px,r=100*(px/e-1-.002),same=i==eb));ins=False;continue
        if not ins and tu and z[i-1]<=-2:ins=True;e=O[i+1];eb=i+1
d=pd.DataFrame(T);st=d[d.why=='stop'];g=st[st.open<st.stop]
pd.set_option('display.width',220)
print('trades',len(d),'win',round((d.r>0).mean()*100,1),'avg',round(d.r.mean(),2),'worst',round(d.r.min(),1));print('stopped',len(st),'at the stop price',len(st)-len(g),'gap through',len(g),'gap avg loss',round(g.r.mean(),1))
b=d[d.r<-20.25];print('worse than -20.2:',len(b),'of which gap stop',(b.why.eq('stop')&(b.open<b.stop)).sum(),'other',b.why.value_counts().to_dict())
print(b.sort_values('r').head(8).round(2).to_string())
