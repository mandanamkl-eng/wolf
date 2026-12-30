// WOLF Pocket: sums in kroner, sizes, sale signal, unknown answers. node trade/engine/tests/pocket_test.js
const P=require('../../pocket.js'),D=require('../../pocket-data.js'),R=P.RULE;let n=0;const ok=(c,m)=>{n++;if(!c){console.error('FAIL',m);process.exit(1)}},near=(a,b,m)=>ok(Math.abs(a-b)<1e-6*Math.max(1,Math.abs(b)),m+` ${a} ${b}`),day='2026-12-28';
{const a=P.answer({loss:.3,day});near(a.pot.fund,5000,'the example for everybody is half and half');near(a.pot.bank,5000,'half in the bank')}
ok(Object.keys(D.goal).length===5*5*4*11&&Object.keys(D.hold).length===100,'table size');
for(const [k,v] of Object.entries(D.goal)){const [T,l,r]=k.split('|');ok(v.length===6&&v[0]>=0&&v[0]<=100&&v[5]>=0&&v[5]<=100-v[0]+13&&v[2]>=v[3]-.002&&v[3]<=1&&v[3]>=1-l/100,'row '+k);
  ok(D.hold[`${T}|${l}|${r}`][3]>=1-l/100,'since 1972 never further down than the limit, on any day '+k)}
for(const A of[1,777,1e4,1e5,2e5,5e6])for(const T of[1,1.5,2,4,5,10,30])for(const L of[.05,.07,.1,.2,.3,.5,1])for(const G of[.01,.04,.1,.5,1])for(const rate of[0,2.7,3.19,4.8]){
  const a=P.answer({amount:A,goal:'profit',gain:G,years:T,loss:L,rate,day}),b=P.answer({amount:10*A,goal:'profit',gain:G,years:T,loss:L,rate,day});
  near(a.pot.fund+a.pot.bank,A,'all money placed');ok(a.pot.fund<=A+1e-9&&a.pot.fund<=Math.max(1,A*L/.6)+1e-6,'size');near(b.pot.worst,10*a.pot.worst,'scales');ok(a.pot.tested<=T,'never a longer past than asked');
  ok(a.pot.sellAt>=A*(1+G)+a.pot.fund*.02-1e-6,'sale covers the goal');ok(a.bank.reaches===(A*(1+rate/100)**T>=A*(1+G)-1e-9)||Math.abs((1+rate/100)**T-1-G)<.004,'bank reaches')}
let a=P.answer({day});ok(a.example.amount&&a.example.goal&&a.example.loss&&a.pot&&a.leave&&a.bank&&!a.error,'nothing chosen still answers');
a=P.answer({amount:10000,goal:'profit',gain:.01,years:1,loss:.1,day});ok(a.pot.fund===1660&&a.pot.win===100&&a.bank.months===5&&a.bank.reaches,'10,000 kr and 1%');ok(a.date==='2027-12-28','date');
a=P.answer({amount:10000,goal:'profit',gain:.01,loss:0});ok(!a.pot&&a.note==='noloss','nothing may be lost');
ok(P.answer({amount:1e4,goal:'sum',sum:9000}).note==='have','has it');ok(P.answer({amount:1e4,goal:'sum',sum:30000,years:5}).note==='toobig','too big');near(P.answer({amount:1e4,goal:'sum',sum:11000,years:3}).gain,.1,'sum');
ok(P.answer({amount:1e4,goal:'profit',years:.5}).note==='short','short');ok(P.answer({amount:1e4,goal:'grow',years:10}).pot===undefined,'grow has no goal sale');
for(const o of[{amount:0},{amount:-1},{amount:NaN},{amount:'x'},{years:0},{gain:-1},{rate:-1},{loss:2},{loss:NaN}])ok(P.answer(o).error,'bad '+JSON.stringify(o));
const p={fund:2000,bank:8000,sellAt:10102,date:'2027-12-28',day};ok(P.now(p).act==='keep'&&P.now({...p,fund:2102}).why==='goal'&&P.now({...p,day:'2027-12-28'}).why==='date','sale signal');ok(P.now({...p,fund:900}).act==='keep','no sale because of a fall');
for(const q of[null,{},{...p,fund:NaN},{...p,fund:undefined},{...p,bank:null},{...p,day:''},{...p,sellAt:0}])ok(P.now(q).act==='unknown','missing price is unknown');
let t=P.trades(1e4,10);ok(!t.ok&&t.min===66700,'10,000 kr is too little');t=P.trades(66700,10);ok(t.ok,'minimum passes');ok(!P.trades(66500,10).ok,'under minimum fails');near(P.trades(5000,10).fees,2486,'fees a year');ok(P.trades(1e5,0,.007).min===0&&!P.trades(1e5,0,.007).ok,'dear currency never passes');
// judge 28 Dec 2026: an empty sum is an example, and the fee behind "too high" is named, as an example or as the reader's own
for(const A of[1e4,1e5]){const e=P.answer({amount:A,goal:'sum',day}),f=P.answer({amount:A,goal:'sum',sum:A*1.2,day});ok(e.example.goal===true&&e.gain===.1,'empty sum is an example');ok(f.example.goal===false&&Math.abs(f.gain-.2)<1e-9,'typed sum is not')}
{const x=P.answer({day}).trade,y=P.answer({fee:0,day}).trade,z=P.answer({fee:39,day}).trade;ok(x.exFee&&x.fee===10&&!y.exFee&&y.fee===0&&y.ok&&!z.exFee&&z.fee===39&&!z.ok&&z.min===260000,'the fee and whose it is '+JSON.stringify([x,y,z]))}
ok(P.bankMonths(.01,0)===null&&P.bankMonths(.12,12)===12,'bank months');console.log('pocket ok',n);
