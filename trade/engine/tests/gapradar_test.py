# Gap Radar: finds +8% jumps in pre-market / market / after-hours, ignores single odd prints, cheap and thin stocks, sends one alert per jump
import sys,json,os,tempfile,pandas as pd,numpy as np
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else '.');import gapradar as G
P=F=0
def ok(c,m):
    global P,F
    if c:P+=1
    else:F+=1;print('FAIL',m)
ET='America/New_York'
def bars(day,prices,start='04:00',vol=100000):
    ix=pd.date_range(f'{day} {start}',periods=len(prices),freq='5min',tz=ET)
    return pd.DataFrame({'Close':prices,'Volume':[vol]*len(prices)},index=ix)
V=dict(dv=5e7);base={'AAA':dict(c=100,d='2026-12-09',up=True,**V),'BBB':dict(c=100,d='2026-12-09',up=False,**V),'CCC':dict(c=4,d='2026-12-09',up=True,**V),'DDD':dict(c=100,d='2026-12-09',up=True,**V),'EEE':dict(c=100,d='2026-12-09',up=True,**V),'FFF':dict(c=100,d='2026-12-09',up=True,dv=2e6)}
now=pd.Timestamp('2026-12-10 07:00',tz=ET)
B={'AAA':bars('2026-12-10',[101,105,109,110],vol=0),   # Yahoo: no volume before the market          # pre-market +10%: alert
   'BBB':bars('2026-12-10',[100,100,120,125]),          # +25% coming back: alert, BIG, not uptrend
   'CCC':bars('2026-12-10',[4,4.5,5,5]),                # +25% but $5 at the limit -> ok? price 5 >= 5 -> alert
   'DDD':bars('2026-12-10',[100,100,100,112]),          # only the last print: ignored
   'EEE':bars('2026-12-10',[100,105,107,107.5]),        # +7.5%: below 8%
   'FFF':bars('2026-12-10',[100,110,110,111],vol=0)}   # thin stock (normally $2M a day), no volume before the market
J=G.scan(B,base,now,'pre');T={j['t']:j for j in J}
ok('AAA' in T and T['AAA']['g']==10.0 and T['AAA']['up'],'AAA +10% pre-market, uptrend: '+str(T.get('AAA')))
ok('BBB' in T and not T['BBB']['up'],'BBB comeback jump flagged as not uptrend')
ok(J[0]['t'] in('BBB','CCC'),'biggest first')
ok('DDD' not in T,'one odd print ignored')
ok('EEE' not in T,'+7.5% not enough')
ok('FFF' not in T,'thin trading ignored')
base2=dict(base,CCC=dict(c=3,d='2026-12-09',up=True,dv=5e7));J=G.scan({'CCC':bars('2026-12-10',[3.5,4.2,4.4,4.5])},base2,now,'pre');ok(not J,'under $5 ignored')
# yesterday's bars must not count
J=G.scan({'AAA':bars('2026-12-09',[101,110,112,113])},base,now,'pre');ok(not J,'stale bars from yesterday ignored')
# after hours: against today's regular close
b=pd.concat([bars('2026-12-10',[100]*78,start='09:30'),bars('2026-12-10',[100,109,110,111],start='16:00')])
J=G.scan({'AAA':b},base,pd.Timestamp('2026-12-10 16:30',tz=ET),'post');ok(J and J[0]['ref']==100 and J[0]['rd']=='2026-12-10' and J[0]['ses']=='post','after hours vs today close: '+str(J[:1]))
# regular session gap
b=bars('2026-12-10',[115,116,117,118],start='09:30');J=G.scan({'AAA':b},base,pd.Timestamp('2026-12-10 09:50',tz=ET),'reg');ok(J and J[0]['g']==18.0,'market-hours gap +18%')
# base not refreshed (same day) -> skip
J=G.scan({'AAA':bars('2026-12-10',[110,111])},{'AAA':dict(c=100,d='2026-12-10',up=True,dv=5e7)},now,'pre');ok(not J,'stale base ignored')
# sessions
S=lambda h:G.session(pd.Timestamp(f'2026-12-10 {h}',tz=ET))
ok(S('03:59') is None and S('04:00')=='pre' and S('09:30')=='reg' and S('15:59')=='reg' and S('16:00')=='post' and S('19:59')=='post' and S('20:00') is None,'sessions')
ok(G.session(pd.Timestamp('2026-12-12 10:00',tz=ET)) is None,'weekend closed')
# message
m=G.message(dict(t='MOD',ref=204.57,px=253.05,g=23.7,up=True,ses='pre'),'Modine wins big AI cooling order')
ok('GAP RADAR · MOD +23.7% pre-market · BIG' in m['title'],'title '+m['title'])
ok('202.44' in m['body'] and 'stop -20%' in m['body'] and 'Modine' in m['body'] and 'Not advice' in m['body'],'body has stop, news, not advice')
m=G.message(dict(t='X',ref=100,px=110,g=10,up=False,ses='post'))
ok('after hours' in m['title'] and 'BIG' not in m['title'] and 'riskier' in m['body'],'small gap after hours, comeback warning')
# main(): one alert per jump, after-hours jump not repeated next pre-market, items kept, max pushes
d=tempfile.mkdtemp();sy=os.path.join(d,'s.txt');open(sy,'w').write('AAA\nBBB\n')
sent=[]
G.load_base=lambda s,DD:base
import types;yf=types.ModuleType('yfinance')
def dl(ch,**k):
    cols=pd.MultiIndex.from_product([ch,['Close','Volume']]);b=bars('2026-12-10',[101,105,109,110]);df=pd.DataFrame(index=b.index,columns=cols,dtype=float)
    for s in ch:df[(s,'Close')]=b.Close.values;df[(s,'Volume')]=b.Volume.values
    return df
yf.download=dl;sys.modules['yfinance']=yf
pl=types.ModuleType('pushlib');pl.webpush_all=lambda m:sent.extend(m);logd=[];pl.log_alerts=lambda m:logd.extend(m);os.environ['RADAR_PUSH']='1';sys.modules['pushlib']=pl
G.pd.Timestamp.now=classmethod(lambda cls,tz=None:pd.Timestamp('2026-12-10 07:00',tz=ET))
sys.argv=['g',sy,d];G.main();ok(len(sent)==2 and all(x['kind']=='info' for x in sent),'2 alerts sent: '+str([x['title'] for x in sent]))
R=json.load(open(os.path.join(d,'radar.json')));ok(len(R['items'])==2 and R['px']['AAA']==110,'radar.json items + prices')
sent.clear();G.main();ok(sent==[],'same jump not sent twice')
# after-hours jump of yesterday seen again in pre-market: same key (ref date) -> not sent
R['sent']=['AAA|2026-12-09','BBB|2026-12-09'];json.dump(R,open(os.path.join(d,'radar.json'),'w'));sent.clear();G.main();ok(sent==[],'after-hours jump not repeated in pre-market')
# many jumps -> max 5 + summary
open(sy,'w').write('\n'.join(f'S{i}' for i in range(9)));G.load_base=lambda s,DD:{f'S{i}':dict(c=100,d='2026-12-09',up=True,dv=5e7) for i in range(9)}
os.remove(os.path.join(d,'radar.json'));sent.clear();G.main();ok(len(sent)==6 and 'more jumps' in sent[-1]['title'],'max 5 alerts + one summary: '+str(len(sent)))
print(f'gap radar: {P} passed, {F} failed')
# ---- AI jumps and the quick AI pass (appended)
P2=F2=0
def ok2(c,m):
    global P2,F2
    if c:P2+=1
    else:F2+=1;print('FAIL',m)
m=G.message(dict(t='MU',ref=100,px=112,g=12,up=True,ses='reg',ai=True),None)
ok2('🤖 MU +12%' in m['title'] and '+11.4%' in m['body'] and '317 past jumps' in m['body'] and '3,024' in m['body'],'AI jump: own title and tested numbers')
m=G.message(dict(t='KO',ref=100,px=112,g=12,up=True,ses='reg'),None);ok2('🤖' not in m['title'] and '317 cases' not in m['body'],'other stocks keep the normal text')
d3=tempfile.mkdtemp();open(os.path.join(d3,'s.txt'),'w').write('AAA\nZZZ\n')
G.ai_list=lambda:['AAA'];sent.clear()
os.environ.pop('RADAR_PUSH',None);logd.clear();sys.argv=['g',os.path.join(d3,'s.txt'),d3,'--ai'];G.main();ok2(sent==[] and not os.path.exists(os.path.join(d3,'radar.json')),'quick pass without a base of today: does nothing')
json.dump(dict(day='2026-12-10',b={'AAA':dict(c=100,d='2026-12-09',up=True,dv=5e7),'ZZZ':dict(c=100,d='2026-12-09',up=True,dv=5e7)}),open(os.path.join(d3,'radar_base.json'),'w'))
json.dump(dict(cards=[],up=[{'t':'OLDUP','ch':9}],dn=[{'t':'OLDDN','ch':-9}]),open(os.path.join(d3,'movers.json'),'w'))
asked=[]
def dl2(ch,**k):
    asked.extend(ch);cols=pd.MultiIndex.from_product([ch,['Close','Volume']]);b=bars('2026-12-10',[101,105,109,110]);df=pd.DataFrame(index=b.index,columns=cols,dtype=float)
    for s in ch:df[(s,'Close')]=b.Close.values;df[(s,'Volume')]=b.Volume.values
    return df
yf.download=dl2;G.main()
ok2('AAA' in asked and 'ZZZ' not in asked,'quick pass downloads the AI stocks only: '+str(sorted(set(asked))[:6]))
ok2(len(logd)==1 and '🤖 AAA' in logd[0]['title'] and [m.get('info') for m in sent]==[1] and 'AAA' in sent[0]['title'],'AI jump: full text in the inbox, one short joined info message for the phone (owner 28 Dec)')
ok2(json.load(open(os.path.join(d3,'radar.json')))['items'][0]['ai'] is True,'jump marked as AI in radar.json')
print(f'gap radar (AI pass): {P2} passed, {F2} failed');sys.exit(1 if (F or F2) else 0)
