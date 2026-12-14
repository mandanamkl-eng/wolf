# movers(): market cards (change vs last close, coins vs 24h ago, today's line) and top movers (only $5+ stocks that normally trade $10M a day)
import sys,pandas as pd,numpy as np
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else '.');import gapradar as G
P=F=0
def ok(c,m):
    global P,F
    if c:P+=1
    else:F+=1;print('FAIL',m)
ET='America/New_York'
def bars(start,prices,freq='5min'):
    ix=pd.date_range(start,periods=len(prices),freq=freq,tz=ET);return pd.DataFrame({'Close':prices,'Volume':0},index=ix)
now=pd.Timestamp('2026-12-14 11:00',tz=ET);V=dict(d='2026-12-11',up=True,dv=5e7)
base={'SPY':dict(c=700,**V),'QQQ':dict(c=600,**V),'DIA':dict(c=480,**V),'A1':dict(c=100,**V),'A2':dict(c=50,**V),'A3':dict(c=20,**V),'CHEAP':dict(c=2,**V),'THIN':dict(c=100,d='2026-12-11',up=True,dv=1e6),'OLD':dict(c=100,**V)}
B={'SPY':pd.concat([bars('2026-12-11 09:30',[690]*20),bars('2026-12-14 04:00',list(np.linspace(700,707,90)))]),
   'QQQ':bars('2026-12-14 09:30',[600,597,594]),'DIA':bars('2026-12-14 09:30',[480,480,481]),
   'BTC-USD':bars('2026-12-13 10:00',[50000]+[50000]*287+[51000]*2),
   'A1':bars('2026-12-14 09:30',[100,112,115]),'A2':bars('2026-12-14 09:30',[50,45,40]),'A3':bars('2026-12-14 09:30',[20,20.2,20.4]),
   'CHEAP':bars('2026-12-14 09:30',[2,3,4]),'THIN':bars('2026-12-14 09:30',[100,130,140]),'OLD':bars('2026-12-11 09:30',[100,150,160])}
M=G.movers(B,base,now);C={c['t']:c for c in M['cards']}
ok(C['SPY']['ch']==1.0 and C['SPY']['px']==707,'SPY +1% vs last close: '+str(C['SPY']['ch']))
ok(len(C['SPY']['sp'])==40 and C['SPY']['sp'][0]==700 and C['SPY']['sp'][-1]==707,'SPY line = today only, 40 points')
ok(C['QQQ']['ch']==-1.0,'QQQ -1%');ok(C['DIA']['n']=='Dow 30','names')
ok(C['BTC']['ch']==2.0,'BTC vs 24h ago +2%: '+str(C.get('BTC',{}).get('ch')))
ok('ETH' not in C and 'GLD' not in C,'missing data -> no card (no crash)')
up=[x['t'] for x in M['up']];dn=[x['t'] for x in M['dn']]
ok(up==['A1','A3'],'up movers sorted: '+str(up));ok(dn==['A2'],'down movers: '+str(dn))
ok('CHEAP' not in up and 'THIN' not in up,'cheap and thin stocks left out');ok('OLD' not in up,'stale stock (no bars today) left out')
ok(all(t not in up+dn for t in ['SPY','QQQ','DIA']),'cards are not in movers')
ok(M['up'][0]['ch']==15.0 and M['dn'][0]['ch']==-20.0,'percent values')
M=G.movers({},{},now);ok(M=={'cards':[],'up':[],'dn':[]},'empty input safe')
print(f'movers: {P} passed, {F} failed');sys.exit(1 if F else 0)
