# AI panic meter: states (panic / first drop / dropping again / normal), one alert a day in the last half hour, live record with the next-day result
import sys,json,os,tempfile,pandas as pd,numpy as np
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else '.');import gapradar as G
P=F=0
def ok(c,m):
    global P,F
    if c:P+=1
    else:F+=1;print('FAIL',m)
ET='America/New_York';AIS=[f'A{i}' for i in range(20)]
def bars(px,day='2026-12-14',t='15:20'):
    ix=pd.date_range(f'{day} {t}',periods=2,freq='5min',tz=ET);return pd.DataFrame({'Close':[px,px],'Volume':0},index=ix)
def setup(moves,h=None):
    base={s:dict(c=100,d='2026-12-11',up=True,dv=5e7,h=h or [0.0]*5) for s in AIS};B={s:bars(100*(1+m)) for s,m in zip(AIS,moves)};return B,base
now=pd.Timestamp('2026-12-14 15:30',tz=ET)
B,base=setup([-0.09]*10+[-0.06]*10);a=G.ai_meter(B,base,now,AIS)
ok(a['k']=='panic' and a['sec']==-7.5 and a['br']==100 and a['n']==20,'panic: -7.5% average, all fell 5%+: '+str(a))
ok(a['worst'][0][1]==-9.0 and len(a['worst'])==5,'worst fallers listed')
B,base=setup([-0.06]*20);ok(G.ai_meter(B,base,now,AIS)['k']=='first','first drop (-6%, quiet week before)')
B,base=setup([-0.06]*20,h=[0.01,-0.05,0,0,0]);ok(G.ai_meter(B,base,now,AIS)['k']=='again','-6% after a -5% day this week = dropping again (no signal)')
B,base=setup([-0.035]*20);ok(G.ai_meter(B,base,now,AIS)['k']=='down','-3.5% = down')
B,base=setup([0.04]*20);ok(G.ai_meter(B,base,now,AIS)['k']=='up','+4% = up')
B,base=setup([0.01,-0.01]*10);ok(G.ai_meter(B,base,now,AIS)['k']=='normal','normal day')
B,base=setup([-0.09]*20);ok(G.ai_meter({k:B[k] for k in AIS[:10]},base,now,AIS) is None,'too few stocks with data: no reading')
B2={s:bars(91,day='2026-12-11') for s in AIS};ok(G.ai_meter(B2,base,now,AIS) is None,'stale bars ignored')
# messages
m=G.ai_message(dict(k='panic',sec=-8.2,br=90,worst=[['MU',-14],['AMD',-12],['NVDA',-11],['LITE',-10],['X',-9]]))
ok('a panic day' in m['title'] and 'fell 8.2%' in m['title'] and '79%' in m['body'] and 'MU, AMD, NVDA, LITE' in m['body'] and 'not a buy signal' in m['body'],'panic message')
m=G.ai_message(dict(k='first',sec=-5.5,br=60,worst=[]));ok('the next day was often down too' in m['title'] and '26%' in m['body'],'first-drop warning')
ok(G.ai_message(dict(k='again',sec=-6,br=60,worst=[])) is None and G.ai_message(dict(k='normal',sec=0,br=0,worst=[])) is None,'no message for other states')
# live record
d=tempfile.mkdtemp();sent=[]
import types;pl=types.ModuleType('pushlib');pl.webpush_all=lambda m:sent.extend(m);pl.log_alerts=lambda m:None;sys.modules['pushlib']=pl
B,base=setup([-0.09]*20);base['SMH']=dict(c=300,d='2026-12-11');B['SMH']=bars(280);a=G.ai_meter(B,base,now,AIS)
early=pd.Timestamp('2026-12-14 11:00',tz=ET);r=G.lab_step(d,a,B,base,early,'reg');ok(sent==[] and r['sig']==[],'no alert before the last half hour')
r=G.lab_step(d,a,B,base,now,'reg');ok(len(sent)==1 and 'panic day' in sent[0]['title'] and r['sig'][0]['smh']==280 and r['sig'][0]['k']=='panic','alert in the last half hour, SMH price written down')
r=G.lab_step(d,a,B,base,now+pd.Timedelta(minutes=10),'reg');ok(len(sent)==1 and len(r['sig'])==1,'only one alert a day')
r=G.lab_step(d,a,B,base,now+pd.Timedelta(minutes=40),'post');ok(len(sent)==1,'nothing new after the close')
base['SMH']=dict(c=288.4,d='2026-12-15');nxt=pd.Timestamp('2026-12-16 05:00',tz=ET);r=G.lab_step(d,None,{},base,nxt,'pre')
ok(r['sig'][0]['r1']==3.0 and r['sig'][0]['d1']=='2026-12-15','next-day result filled: +3.0%: '+str(r['sig'][0]))
L=json.load(open(os.path.join(d,'lab.json')));ok(L['start']=='2026-12-14' and len(L['sig'])==1,'record kept on disk')
d2=tempfile.mkdtemp();sent.clear();B,base=setup([-0.06]*20,h=[0,-0.05,0,0,0]);base['SMH']=dict(c=300,d='2026-12-11');B['SMH']=bars(285)
r=G.lab_step(d2,G.ai_meter(B,base,now,AIS),B,base,now,'reg');ok(sent==[] and r['sig']==[],'"dropping again" sends nothing')
sent.clear();B,base=setup([-0.09]*20);base['SMH']=dict(c=300,d='2026-12-11');B['SMH']=bars(280);r=G.lab_step(tempfile.mkdtemp(),G.ai_meter(B,base,now,AIS),B,base,now,'reg',dry=True);ok(sent==[] and len(r['sig'])==1,'dry run records but does not push')
ok(len(G.ai_list())>=40,'AI list file read: '+str(len(G.ai_list())))
print(f'ai meter: {P} passed, {F} failed');sys.exit(1 if F else 0)
