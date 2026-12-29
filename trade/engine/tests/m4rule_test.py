# WOLF Swing rule: the best signal of the day only, at most 3 new stock trades a week, always on; in a weak market the buy says HALF money
import sys,types,pandas as pd,numpy as np
sys.path.insert(0,sys.argv[1] if len(sys.argv)>1 else '.');import m4
P=F=0
def ok(c,m):
    global P,F
    if c:P+=1
    else:F+=1;print('FAIL',m)
days=pd.bdate_range('2026-12-07',periods=10)   # Mon 7 Dec .. Fri 18 Dec
def frame(sig,r2):
    return pd.DataFrame({'O':100.,'H':101.,'L':99.,'C':100.,'e20':104.,'r2':r2,'sig':sig,'exit':False},index=days)
X={'AAA':frame(True,5.0),'BBB':frame(True,2.0),'CCC':frame(True,8.0),'DDD':frame(True,1.0),'EEE':frame(True,9.0)}
S={};msgs=[]
for d in days[:5]:m4.step(S,X,d,'stocks',msgs,market=True,weak=False)
buys=[m for m in msgs if m['kind']=='buy']
ok([m['t'] for m in buys]==['DDD','BBB','AAA'],'week 1: one a day, lowest RSI(2) first, stops at 3: '+str([m['t'] for m in buys]))
ok(len(S['open'])==3 and all(not p.get('half') for p in S['open'].values()),'3 open, none half')
ok(buys[0]['stop']==85.0 and buys[0]['tg']==104.0 and buys[0]['half'] is False,'stop -15%, target EMA20, not half')
n0=len(buys)
for d in days[5:7]:m4.step(S,X,d,'stocks',msgs,market=True,weak=True)
b2=[m for m in msgs if m['kind']=='buy'][n0:]
ok([m['t'] for m in b2]==['AAA','CCC'][:0]+['CCC','EEE'],'new week: buying again, next best that is not held: '+str([m['t'] for m in b2]))
ok(all(m['half'] for m in b2) and S['open']['CCC'].get('half') is True,'weak market: marked half money')
ti,bo=m4.text(b2[0]);ok('Take a look: CCC' in ti and 'BUY' not in ti and 'not a buy call' in bo and 'Stop-loss' in bo,'25 Dec 2026: the Swing alert says take a look, not BUY, and still carries the stop: '+ti+' | '+bo[:90]);ok('BUY CCC' not in ti and 'HALF of your usual money' in bo and 'at most 3 a week' in bo and '68%' in bo,'weak-market buy text: '+bo[-150:])
_q=dict(t='AAA',src='stocks',kind='buy',px=100,stop=85,tg=None,pid='AAA|m4|2026-12-24');ok(' on Thu 28 Jan at the latest' in m4.text(_q)[1],'latest sale = 22 market days after the signal (Christmas, New Year and 18 Jan are closed): '+m4.text(_q)[1][-120:])
ti,bo=m4.text(buys[0]);ok('HALF' not in bo and 'Stop-loss: 85.00 (-15%)' in bo and 'When to sell' in bo and 'Amount' in bo and 'Usually 2 to 10 days' in bo,'normal buy text has no half-money line')
S2={};m2=[];m4.step(S2,X,days[0],'stocks',m2,market=False,weak=False);ok(m2==[],'market=False (catch-up day / no S&P data) still opens nothing')
# coins keep their own rule: 1 a day, no weekly limit, gated by BTC
Xc={'ETH':frame(True,3.0),'SOL':frame(True,4.0),'XRP':frame(True,5.0),'ADA':frame(True,6.0)};Sc={};mc=[]
for d in days[:5]:m4.step(Sc,Xc,d,'coins',mc,market=True)
ok(len([m for m in mc if m['kind']=='buy'])==4,'coins: one a day, no weekly limit (4 coins in 4 days)')
ok(m4.MAXD=={'stocks':1,'coins':1} and m4.MAXW=={'stocks':3},'limits')
print(f'm4 rule: {P} passed, {F} failed');sys.exit(1 if F else 0)
