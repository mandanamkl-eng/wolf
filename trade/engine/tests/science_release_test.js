// Offline policy/synthetic fixtures; no networking, no trades, no financial backtest.
// Run: node trade/engine/tests/science_release_test.js trade/index.html
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||'trade/index.html','utf8');
function between(a,b){const i=html.indexOf(a),j=html.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return html.slice(i,j)}
const RealDate=Date;let now=Date.parse('2026-12-22T16:00:00Z');
class DateMock extends Date{constructor(...a){super(...(a.length?a:[now]))}static now(){return now}}
const ctx={__quiet(){},tdChk:()=>'',   /* '' = the server confirmed every part of the answer; without it there is no Buy (slow_phone_test) */
  Date:DateMock,Intl,console,CR:{BTC:true},D:{at:'2026-12-22T15:58:00Z',items:{}},window:{PXT:{}},
  pxNow:()=>100,entryDeadline:()=>now+60000,tradeNums:()=>({buy:100,stop:95,tg:110}),m4Wait:()=>false,
  kind:t=>t==='BTC'?'crypto':'stocks',TF:['5m','10m','15m','30m','1h','2h','3h','4h','8h','1d','1w','2w','1M'],PTF:'5m',
  S:{en:{fc_up:'Leaning up',fc_dn:'Leaning down',fc_mx:'Mixed',fc_cyu:'cycle rising',fc_cyd:'cycle falling',fc_mlo:'low momentum',fc_mhi:'high momentum',fc_mmid:'mid momentum',fc_ta:'above trend',fc_tb:'below trend',fc_until:'until'}},
  gdSeq:()=>[['D',2,1]],fmt:d=>d.toISOString(),N:(x)=>String(x),};
vm.createContext(ctx);
const snippets=[
  between('const nyOff=','function entryDeadline('),
  between('const NYH=','const DAYN='),
  between('const TFM=','function regCx('),
  between('const WAIT_HOLD=','const wcEma='),
  between('function pxTake(','function pxWhen('),
  between('const NYF=','\n'),
  between('const TSZ=','const fmtP='),
  between('function gdTime(','function phases('),
  between('function dirOne(','function phAgree('),   // the price row of Cycle research reads the one price line
  between('function fcast(','// ---- My trades:'),
  between('const isDip=','\n'),   // no dips.js here: every signal of this test is an ordinary one
  between('const ENTRY_MODE=','function decide(pid,')
];
// Some top-level source snippets declare unused objects; they do not run browser code.
ctx.LVL='pro';vm.runInContext(snippets.join('\n'),ctx);
const e=(s)=>vm.runInContext(s,ctx);
const eq=(a,b,m)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);
const ms=d=>RealDate.parse(d)/60000, asIso=m=>new RealDate(m*60000).toISOString();
function times(frame,start,k,cr=false){
  const g={tm:Array.isArray(start)?start.map(ms):[ms(start)],frame,cr,k};Object.assign(ctx,g);return e('futTimes(tm,frame,cr,k)').map(asIso)}
eq(times('5m','2026-12-23T20:55:00Z',2),['2026-12-24T14:30:00.000Z','2026-12-24T14:35:00.000Z'],'RTH next open');
eq(times('5m','2026-12-24T17:55:00Z',2),['2026-12-28T14:30:00.000Z','2026-12-28T14:35:00.000Z'],'early close and holiday');
eq(times('10m','2026-03-06T20:50:00Z',2),['2026-03-09T13:30:00.000Z','2026-03-09T13:40:00.000Z'],'DST local session');
eq(times('15m','2026-12-24T17:45:00Z',1),['2026-12-28T14:30:00.000Z'],'15m early close');
eq(times('4h','2026-12-22T18:30:00Z',2),['2026-12-23T14:30:00.000Z','2026-12-23T18:30:00.000Z'],'4h RTH bars');
eq(times('4h',['2026-12-22T13:00:00Z','2026-12-22T17:00:00Z'],2),['2026-12-22T21:00:00.000Z','2026-12-23T09:00:00.000Z'],'4h extended session grid');
eq(times('1h','2026-12-23T23:00:00Z',4),['2026-12-24T00:00:00.000Z','2026-12-24T09:00:00.000Z','2026-12-24T10:00:00.000Z','2026-12-24T11:00:00.000Z'],'extended grid continues on the early-close morning');
eq(times('4h','2026-12-23T21:00:00Z',5),['2026-12-24T09:00:00.000Z','2026-12-24T13:00:00.000Z','2026-12-24T17:00:00.000Z','2026-12-28T09:00:00.000Z','2026-12-28T13:00:00.000Z'],'no candle after the 13:00 close, holiday and weekend skipped');
const mix=['14','15','16','17'].flatMap(d=>['12:00','14:30','15:30','21:00'].map(h=>`2026-12-${d}T${h}:00Z`));eq(times('1h',mix,5),['2026-12-18T12:00:00.000Z','2026-12-18T14:30:00.000Z','2026-12-18T15:30:00.000Z','2026-12-18T21:00:00.000Z','2026-12-21T12:00:00.000Z'],'mixed vendor grid repeats the times really seen');
eq(times('1h','2026-12-22T14:15:00Z',2),[],'ambiguous timestamps fail closed');
eq(times('1d','2026-12-24T14:30:00Z',1),['2026-12-28T14:30:00.000Z'],'daily next exchange day');
eq(times('1w','2026-12-21T00:00:00Z',1),['2026-12-28T00:00:00.000Z'],'weekly period label');
eq(times('1M','2026-12-01T00:00:00Z',2,true),['2027-01-01T00:00:00.000Z','2027-02-01T00:00:00.000Z'],'true monthly periods');
eq(times('5m','2026-12-24T17:55:00Z',2,true),['2026-12-24T18:00:00.000Z','2026-12-24T18:05:00.000Z'],'24/7 crypto');
assert.equal(e("signalTime('2026-07-08 16:00',false)"),RealDate.parse('2026-07-08T20:00:00Z'),'summer DST');
assert.equal(e("signalTime('2026-12-24',false)"),RealDate.parse('2026-12-24T18:00:00Z'),'half-day signal');
assert.equal(e("signalTime('2026-12-22T16:00:30Z',false)"),RealDate.parse('2026-12-22T16:00:30Z'),'explicit offset not reapplied');
assert(e('dataFresh()'));ctx.D.at='2026-12-22T16:00:01Z';assert(!e('dataFresh()'));ctx.D.at='2026-12-22T15:58:00Z';
ctx.window.PXT.NVDA={ts:now+1};assert(e("pxStale('NVDA')"),'future quote cannot be fresh');
ctx.window.PXT.NVDA={ts:now-1200};assert(!e("pxStale('NVDA')"),'fresh RTH quote');
ctx.window.PXT.NVDA={ts:now-7*60000};assert(e("pxStale('NVDA')"),'old quote');
ctx.window.PXT.NVDA={ts:now-1200};
assert.equal(e("sourceCheck('NVDA').why"),'sourceunknown');
const close=RealDate.parse('2026-12-21T21:00:00Z')/1000, daily=RealDate.parse('2026-12-21T14:30:00Z')/1000;
ctx.D.items.NVDA={tf:{'5m':{ind:{t:[close-300],c:[99.95]}},'1d':{ind:{t:[daily],c:[100]}}}};
assert(e("sourceCheck('NVDA').ok"),'previous completed matched close available during next open');
ctx.D.items.NVDA.tf['5m'].ind.c=[95];assert.equal(e("sourceCheck('NVDA').why"),'sources');
ctx.D.items.NVDA.tf['5m'].ind.c=[99.95];ctx.D.items.NVDA.tf['5m'].ind.t=[close-600];assert(e("srcGap('NVDA').incomplete"));
ctx.D.items.NVDA.tf['5m'].ind.t=[close-300];
assert.equal(e("sourceCheck('MU').why"),'sourceunknown','MU has no hand-written hold any more: same rule as every stock');e("WAIT_HOLD.MU=1");assert.equal(e("sourceCheck('MU').why"),'sources','a held symbol stays held');e("delete WAIT_HOLD.MU");
assert.deepEqual(JSON.parse(JSON.stringify(e("sourceCheck('BTC')"))),{ok:true,single:true},'a coin has one source and says so');
const pid=['NVDA','4h',{},'NVDA|4h|s'];ctx.pid=pid;
// judge 23 Dec 2026 (1): only a rule tagged "tested" in the claims table may be READY; any other is WAIT / watch
ctx.clm=k=>({tag:k==='4hb'?'too_few':'tested',buy:k==='4h'});ctx.pid2=['NVDA','4hb',{},'NVDA|4hb|s'];ctx.pid3=['NVDA','tps',{},'NVDA|tps|s'];
// owner 23 Dec 2026: tested is not enough, the rule must clearly beat buying on any day (claims field "buy")
assert.equal(e('decideX(pid3).k')+'/'+e('decideX(pid3).why')+'/'+e('decideX(pid3).rk'),'WAIT/watch/tps','a tested rule without that edge is watched, not bought');assert.equal(e('decideX(pid2).k')+'/'+e('decideX(pid2).why'),'WAIT/watch','a rule whose test is too thin never says READY');
assert.equal(e('decideX(pid).k'),'READY'); assert.equal(e('decideX(pid).unproven'),true,'a valid signal is always labelled unproven');assert(html.includes('Test signal: profit after costs is not proven.'));
ctx.tradeNums=()=>({buy:100,stop:null,tg:110});assert.equal(e('decideX(pid).why'),'riskunverified');
ctx.tradeNums=()=>({buy:100,stop:105,tg:110});assert.equal(e('decideX(pid).k'),'STOP');
ctx.tradeNums=()=>({buy:100,stop:95,tg:110});ctx.window.PXT.NVDA={ts:now-10*60000};assert.equal(e('decideX(pid).why'),'stale');ctx.window.PXT.NVDA={ts:now-1};
ctx.D.items.NVDA.tf['5m'].ind.c=[95];assert.equal(e('decideX(pid).why'),'sources');ctx.D.items.NVDA.tf['5m'].ind.c=[100];
const pc=Array.from({length:100},(_,i)=>100+Math.sin(i)*.1+i*.01), tm=pc.map((_,i)=>Math.floor(now/60000)-5*(99-i)-5);
ctx.x={pc,tm,vh:pc.map((_,i)=>Math.sin(i)),sh:pc.map(()=>1),tr:pc.map(()=>100),fmp:{f:[0,1,0]}};ctx.d=new DateMock(now+5*60000);
// 23 Dec 2026: one move size for every timeframe (turnR = range at a moment)
const dd=[];for(let i=0,x=RealDate.parse('2026-12-21T05:00:00Z');dd.length<120;x-=864e5)if(![0,6].includes(new RealDate(x).getUTCDay()))dd.unshift(x/60000);
const dc=dd.map((_,i)=>100*(1+(i%2?.01:0)));ctx.it={tf:{'5m':ctx.x,'1d':{pc:dc,tm:dd}}};
const r=e("turnR('NVDA',it,false,d,'5m')");assert(r&&r.validated===false&&r.tested===true);assert.equal(r.origin,pc.at(-1));assert(Math.abs(r.lo*r.hi/r.origin**2-1)<1e-9,'the range is centred on the start price');assert(r.hi/r.origin-1<.004,'minutes away: a fraction of a percent');
assert.equal(e("turnR('NVDA',{tf:{'5m':x}},false,d,'5m')"),null,'no daily history: no price');assert.equal(e("turnR('VIX',it,false,d,'5m')").tested,false,'not in the test: no tested claim');
ctx.d=new DateMock(now-60000);assert.equal(e("turnR('NVDA',it,false,d,'5m')"),null,'no past prediction as future');
ctx.d=new DateMock(now+15*864e5);const fr=e("turnR('NVDA',it,false,d,'1d')");assert(fr&&fr.pct>r.pct,'every coming date has a size, a far one a bigger size');
ctx.d=new DateMock(now+3600000);ctx.d2=new DateMock(now+7200000);const p1=e("turnR('NVDA',it,false,d,'5m')"),p2=e("turnR('NVDA',it,false,d2,'5m')");assert(p2.pct>p1.pct&&p2.pct<2,'an hour is small, two hours are wider');
eq([e("turnR('NVDA',it,false,d2,'5m').hi")],[e("turnR('NVDA',it,false,new Date(d2.getTime()),'5m').hi")],'same moment, same range');
ctx.it={tf:{'5m':ctx.x,'4h':ctx.x}};const out=e("fcast('NVDA',it)");assert(out.includes('Cycle research'));assert(out.includes('5m'));assert(!out.includes('4h'));assert(out.includes('not been established'));
assert(!html.includes('about 7 in 10'),'unvalidated band probability removed');
console.log('PASS: 35+ offline assertions on exact source functions; calendar/DST, source gap, stale/future, stop gate and unproven label, forecast anchoring and selected-frame summary. No market performance tested.');
