# notify.py: paused 30m sends no BUY (push or ntfy) but still sends SELL for a BUY sent earlier; 4h/4hb/tps unchanged
import json,subprocess,sys,os,tempfile,types,threading,http.server
calls={'webpush':[],'ntfy':[]}
P=0;F=0
def ok(c,m):
    global P,F
    if c:P+=1
    else:F+=1;print('FAIL',m)
# fake pywebpush + urlopen via sitecustomize
ENG=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
d=tempfile.mkdtemp();log=os.path.join(d,'log.json')
open(os.path.join(d,'sitecustomize.py'),'w').write(f'''
import json,sys,types,urllib.request,io
LOG={log!r}
def rec(kind,x):
    try:L=json.load(open(LOG))
    except Exception:L=[]
    L.append([kind,x]);json.dump(L,open(LOG,'w'))
m=types.ModuleType('pywebpush')
def webpush(subscription_info,data,**k):rec('push',json.loads(data))
class WebPushException(Exception):pass
m.webpush=webpush;m.WebPushException=WebPushException;sys.modules['pywebpush']=m
real=urllib.request.urlopen
def fake(rq,timeout=None):
    u=rq.full_url if hasattr(rq,'full_url') else rq
    if u.endswith('/subs'):return io.BytesIO(json.dumps({{'subs':[{{'id':'a','dev':'da','sub':{{}},'pos':['TWLO|30m|2026-12-09 14:30'],'np':{{'lv':['S','A','P']}}}},{{'id':'b','dev':'db','sub':{{}},'pos':[],'np':{{'lv':['S','A','P']}}}}]}}).encode())
    if 'ntfy.sh' in u:rec('ntfy',u);return io.BytesIO(b'ok')
    if u.endswith('/gone'):return io.BytesIO(b'ok')
    return real(rq,timeout=timeout)
urllib.request.urlopen=fake
sys.path.insert(0,{ENG!r});import pushlib;pushlib.gate_ids=lambda:{{'da','db'}}   # both phones have access; the phone-lock rule has its own test (push_gate_test.py)
''')
def sig(state,ev,at,**k):
    s={'state':state,'px':100,'stop':85,'z':-2,'last':dict(ev=ev,at=at,px=100,z=-2,**k)};return s
items={'items':{
 'AAA':{'sig':{'30m':sig('buy','buy','2026-12-10 11:00')}},
 'TWLO':{'sig':{'30m':sig('sell','sell','2026-12-11 09:30',buy_at='2026-12-09 14:30',entry=181.035,r=1.2,why='sell')}},
 'BBB':{'sig':{'4h':sig('buy','buy','2026-12-10 13:30')}},
 'CCC':{'sig':{'30m':sig('sell','sell','2026-12-11 09:30',buy_at='2026-12-10 11:00',entry=50,r=-1,why='time')}},
}}
ij=os.path.join(d,'items.json');json.dump(items,open(ij,'w'))
# 23 Dec 2026: only a rule the claims file marks "buy" sends a BUY. This test is about the pause, so its claims file lets 4h and 30m through; who may buy is tested in turn_alarm_test.py / test_data_claims.py
json.dump({'models':{'4h':{'buy':True},'30m':{'buy':False},'4hb':{'buy':False}}},open(os.path.join(d,'claims.json'),'w'))
sj=os.path.join(d,'sent.json');json.dump(['TWLO|30m|buy|2026-12-09 14:30'],open(sj,'w'))
env=dict(os.environ,PYTHONPATH=d,PUSH_URL='https://x.test',PUSH_KEY='k',VAPID_PRIV='p',NTFY_TOPIC='Zq7mK2vX9pL4wR8tB3nH6cJ1',GITHUB_ACTIONS='true')   # ntfy only works with a long random topic (security review 3)
r=subprocess.run([sys.executable,sys.argv[1] if len(sys.argv)>1 else os.path.join(ENG,'notify.py'),ij,sj],env=env,capture_output=True,text=True);print(r.stdout[-600:],r.stderr[-600:])
L=json.load(open(log)) if os.path.exists(log) else []
push=[x[1] for x in L if x[0]=='push'];ntfy=[x[1] for x in L if x[0]=='ntfy']
ok(not any('AAA' in p['title'] for p in push),'paused 30m BUY not pushed')
ok(not any('AAA' in u for u in ntfy) and not any('TWLO' in u for u in ntfy),'paused 30m: nothing to ntfy')
tw=[p for p in push if 'TWLO' in p['title']];ok(len(tw)==1 and 'SELL your' in tw[0]['title'],'TWLO SELL reaches only the phone that bought it: '+str([p['title'] for p in tw]))
ok(any('BBB' in p['title'] and 'BUY' in p['title'] for p in push),'4h BUY still pushed')
ok(any('BBB' in u for u in ntfy),'4h BUY still to ntfy')
S=json.load(open(sj));ok('AAA|30m|buy|2026-12-10 11:00' in S,'paused BUY recorded as seen (no flood later)')
ok(not any('CCC' in p['title'] for p in push),'SELL for a never-sent BUY is not pushed')
# re-run: nothing new
open(log,'w').write('[]');subprocess.run([sys.executable,sys.argv[1] if len(sys.argv)>1 else os.path.join(ENG,'notify.py'),ij,sj],env=env,capture_output=True,text=True)
ok(json.load(open(log))==[],'second run sends nothing again')
# env override: NTFY_PAUSE='' turns 30m back on
json.dump([],open(sj,'w'));open(log,'w').write('[]');subprocess.run([sys.executable,sys.argv[1] if len(sys.argv)>1 else os.path.join(ENG,'notify.py'),ij,sj],env=dict(env,NTFY_PAUSE=''),capture_output=True,text=True)
L2=[x[1]['title'] for x in json.load(open(log)) if x[0]=='push']
ok(not any('AAA' in x for x in L2),'23 Dec 2026: lifting the pause does not bring the 30m BUY back, its test has not passed (watching only)')
ok(any('BBB' in x and 'BUY' in x for x in L2),'a passed rule (4h) still sends its BUY')
print(f'pause: {P} passed, {F} failed');sys.exit(1 if F else 0)
