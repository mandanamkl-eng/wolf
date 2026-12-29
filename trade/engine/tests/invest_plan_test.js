// Long-term plan (invest-plan.js): node invest_plan_test.js
// Optional: node invest_plan_test.js replay.json compares the code with the tested rule on private price data (see research/invest-plan/README.md).
const I=require('../../../invest-plan.js'),fs=require('fs');let P=0,F=0;
const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}},near=(a,b)=>Math.abs(a-b)<1e-6;
const b={start:'2027-01',goal:'2042-01',amount:1000,size:'full',fund:0,savings:0},S=o=>I.step({...b,month:'2027-02',...o});
let r=S({});ok(r.action==='buy'&&r.toFund===1000&&!r.sell&&!r.toSavings,'buys all at full size');
r=S({size:'calm'});ok(r.toFund===600&&r.toSavings===400,'calm is 60/40');
// short plans never touch the fund; the line is exactly 10 years
r=S({goal:'2036-12'});ok(r.action==='savings'&&r.toFund===0&&r.toSavings===1000,'9y11m is savings');
r=S({goal:'2037-01'});ok(r.action==='buy','10y is the fund');
// sale: starts 36 months before, equal parts, new money to savings, never from price
r=S({month:'2038-12',fund:36000});ok(r.action==='buy'&&!r.sell,'37 months left still buys');
r=S({month:'2039-01',fund:36000});ok(r.action==='sell'&&near(r.sell,1000)&&r.part===36&&r.toFund===0&&r.toSavings===1000,'36 left sells 1/36');
let f=36000,sum=0;for(let k=0;k<36;k++){const y=2039+Math.floor(k/12),m=String(k%12+1).padStart(2,'0');r=S({month:y+'-'+m,fund:f});ok(near(r.sell,1000),'equal parts '+k);f-=r.sell;sum+=r.sell}ok(near(f,0)&&near(sum,36000),'fund is empty after 36 sales');
r=S({month:'2042-01',fund:500});ok(r.action==='done'&&r.sell===500&&r.toFund===0,'goal month: done');
r=S({month:'2050-01',fund:0});ok(r.action==='done','after the goal: done');
// a crash changes nothing: same new-money split whatever the fund is worth outside January
for(const fund of [0,1,1e5,3e4])ok(S({month:'2030-06',fund,size:'calm'}).toFund===600&&!S({month:'2030-06',fund,size:'full'}).sell,'price does not matter '+fund);
// January rebalance, only when more than 5 points off, never in the first month
r=S({month:'2030-01',size:'calm',fund:80000,savings:19000});ok(near(r.sell,20000)&&r.toSavings===1000,'January sells back to 60');
r=S({month:'2030-01',size:'calm',fund:40000,savings:59000});ok(r.toFund===1000&&near(r.move,19000)&&r.toSavings===0,'January buys back to 60');
r=S({month:'2030-01',size:'calm',fund:63000,savings:36000});ok(r.toFund===600&&!r.sell&&!r.move,'inside 5 points: nothing');
r=S({month:'2027-01',size:'calm'});ok(r.toFund===600,'first month in January is a normal buy');
// money is never created: new money = toFund + toSavings, in every state
for(const size of ['full','calm'])for(let k=0;k<200;k++){const y=2027+Math.floor(k/12),m=String(k%12+1).padStart(2,'0'),fund=(k*7919)%90000,savings=(k*104729)%50000,x=S({month:y+'-'+m,size,fund,savings});
  ok(near(x.toFund+x.toSavings,1000)&&x.sell>=0&&x.sell<=fund+1e-6&&x.move>=0&&x.move<=savings+1e-6&&x.toFund>=0&&x.toSavings>=0,'no money made or lost '+size+k)}
// bad input is refused, never guessed
for(const [o,e] of [[{amount:-1},'amount'],[{amount:NaN},'amount'],[{amount:'1000'},'amount'],[{fund:-5},'amount'],[{goal:'2042-13'},'date'],[{goal:'x'},'date'],[{goal:'2026-01'},'date'],[{month:'2026-12'},'date'],[{size:'3x'},'size']])ok(S(o).error===e,'refuses '+JSON.stringify(o));
let p=I.plan(b);ok(p.fund&&p.firstSale==='2039-01'&&p.lastBuy==='2038-12'&&p.goal==='2042-01','calendar '+JSON.stringify(p));ok(!I.plan({...b,goal:'2030-01'}).fund,'short calendar');
const w={world:true,index:true,companies:1400,cost:.2,leverage:false};ok(I.fundOk(w).ok,'world fund ok');
for(const o of [{world:false},{index:false},{companies:50},{cost:1.5},{cost:undefined},{leverage:true},{leverage:undefined}])ok(!I.fundOk({...w,...o}).ok,'refuses fund '+JSON.stringify(o));ok(!I.fundOk().ok,'no facts = no');
// replay of the tested rule on real prices (file is not in the repo)
if(process.argv[2]){const D=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));let max=0;for(const c of D.cases){let U=0,cash=0;const at=k=>D.month[c.i+k],N=c.n;for(let k=0;k<N;k++){const q=D.px[c.i+k];if(k)cash*=D.cash[c.i+k]/D.cash[c.i+k-1];
    const x=I.step({start:at(0),goal:at(N),month:at(k),amount:1000,size:c.size,fund:U*q,savings:cash});cash+=1000;const buy=x.toFund+x.move;U+=buy*.999/q-x.sell/q;cash+=x.sell*.999-buy}
    cash*=D.cash[c.i+N]/D.cash[c.i+N-1];const v=(U*D.px[c.i+N]*.999+cash)/(N*1000);max=Math.max(max,Math.abs(v-c.x));ok(Math.abs(v-c.x)<1e-6,`replay ${at(0)} ${N/12}y ${c.size}: ${v} vs ${c.x}`)}console.log(D.cases.length+' plans replayed, largest difference '+max)}
console.log(`invest plan: ${P} passed, ${F} failed`);process.exit(F?1:0);
