// WOLF assistant: asks the money and the plan once, then one sentence a day (buy X with Y / sell X / nothing), money per trade on the BUY card and in the buy question, half in a weak market
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const T0=Date.parse('2026-12-17T14:50:00Z');   // fixed clock: a Thursday, US market open, inside the 30-min WOLF Swing entry window (review 1358: a signal of TODAY waits for the next open)
const errs=[];const BV=(H.match(/const BUILD='([^']*)'/)||[])[1];
const today=new Date(T0).toISOString().slice(0,10),at=new Date(T0-3600e3).toISOString().slice(0,16).replace('T',' ');
const M=(half)=>({open:{EL:{kind:'stocks',sig_d:'2026-12-16',px:110,stop:93.5,tg:114.2,half}},closed:[],wk:{},intense:{open:null},start:today,mkt:{ok:!half,half},view:{}});
const EMPTY={at:new Date(T0-600e3).toISOString(),n:0,items:wolfSrc(['EL'],{EL:110},T0)};   // second price source (22 Dec rule)
const mk=async(o)=>{const cx=await b.newContext({viewport:{width:390,height:900},serviceWorkers:'block'});await cx.clock.install({time:T0});const p=await cx.newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await p.route(/version\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({v:BV})}));
 await p.route(/data\/m4\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(o.m4)}));await p.route(/data\/elc\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(o.elc||EMPTY)}));await p.route(/data\/(live|px)\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({at:'2026-12-17T14:48:00Z',ses:'reg',px:{EL:110,TWLO:165}})}));
 await p.addInitScript(i=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');for(const [k,v] of Object.entries(i))localStorage.setItem(k,v)},o.ls||{});
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2500);return p};
// first visit: the questions
let p=await mk({m4:M(false)});let t=await p.textContent('#asst');ok(/How much money do you want to use for trading/.test(t),'asks the money first');
await p.click('#asN');ok(await p.$eval('#asA',e=>e.style.borderColor!==''),'empty amount is not accepted');
await p.click('[data-acur="kr"]');await p.fill('#asA','20000');await p.click('#asN');await p.waitForTimeout(200);
t=await p.textContent('#asst');ok(/How careful should I be/.test(t)&&/About 1 000 NOK in each trade/.test(t)&&/About 2 000 NOK in each trade \(10%\)/.test(t),'second question with amounts in NOK: '+t.replace(/\s+/g,' ').slice(0,160));
await p.click('[data-apct="0.10"]');await p.waitForTimeout(300);
t=await p.textContent('#asst');ok(/Today: buy EL with 2 000 NOK\./.test(t)&&!/Stop 93\.5/.test(t)&&/on the EL card below/.test(t),'day answer: buy EL with 2 000 NOK, stop/target only on the card (owner 17 Dec: say it once): '+t.replace(/\s+/g,' ').slice(0,120));
ok(/My money\s*20 000 NOK/.test(t)&&/In trades\s*0 NOK/.test(t),'money boxes');
ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('wt_budget')).amt===20000&&localStorage.getItem('wt_cur')==='kr'),'saved on this phone');
ok(/Put 2 000 NOK/.test(await p.$eval('[data-card^="EL|"]',e=>e.innerText)),'BUY card shows the money');
await p.click('[data-card^="EL|"] [data-bought]');await p.waitForTimeout(400);ok(await p.$eval('#mtA',e=>+e.value===2000),'buy question is filled with 2000');
await p.click('#mtY');await p.waitForTimeout(500);t=await p.textContent('#asst');ok(/Nothing to do today/.test(t)&&/In trades\s*2 000 NOK/.test(t),'after buying: nothing to do, 2 000 NOK in trades');
await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(2000);ok(/Nothing to do today/.test(await p.textContent('#asst')),'remembered after a restart');
await p.click('#asC');await p.waitForTimeout(200);ok(await p.$eval('#asA',e=>+e.value===20000),'change: starts again with the saved amount');
// weak market: half
p=await mk({m4:M(true),ls:{wt_cur:'kr',wt_budget:JSON.stringify({amt:20000,pct:0.1})}});t=await p.textContent('#asst');
ok(/Today: buy EL with 1 000 NOK\./.test(t)&&/half of your usual amount/.test(t),'weak market: half (1 000 NOK)');ok(/Put 1 000 NOK · ½/.test(await p.$eval('[data-card^="EL|"]',e=>e.innerText)),'BUY card: half');
// careful plan, dollars, rounding
p=await mk({m4:M(false),ls:{wt_cur:'$',wt_budget:JSON.stringify({amt:3333,pct:0.05})}});ok(/Today: buy EL with \$160\./.test(await p.textContent('#asst')),'careful 5% of $3,333 = $160 (rounded down, never above the plan, audit W10): '+(await p.textContent('#asst')).replace(/\s+/g,' ').slice(0,60));
// a SELL comes first
const E={at:new Date(T0-600e3).toISOString(),n:1,items:{TWLO:{sym:'TWLO',px:165,lv:{},ft:{},tf:{},sig:{'30m':{state:'sell',px:165,last:{ev:'sell',why:'time',buy_at:'2026-12-09 14:30',entry:181,at,px:165,r:-8}}}}}};
p=await mk({m4:M(false),elc:E,ls:{wt_budget:JSON.stringify({amt:2000,pct:0.1}),wt_pos:JSON.stringify({'TWLO|30m|2026-12-09 14:30':{px:181,amt:200,ts:Date.now()}})}});
ok(/Sell TWLO now\./.test(await p.textContent('#asst')),'a SELL is the answer of the day');
// nothing at all
p=await mk({m4:{open:{},closed:[],intense:{open:null},mkt:{ok:true}},ls:{wt_budget:JSON.stringify({amt:2000,pct:0.1})}});ok(/Nothing to do today/.test(await p.textContent('#asst')),'quiet day');
// skipped buy is not proposed
p=await mk({m4:M(false),ls:{wt_budget:JSON.stringify({amt:2000,pct:0.1}),wt_skip:JSON.stringify({['EL|m4|2026-12-16']:Date.now()})}});ok(/Nothing to do today/.test(await p.textContent('#asst')),'a skipped BUY is not proposed');
// level 2: eToro one-tap offered on every level
p=await mk({m4:M(false),ls:{wt_lvl:'beg'}});await p.evaluate(()=>brokerSheet());await p.waitForTimeout(300);ok(!!(await p.$('#brKeys'))&&/your own key; Demo first; Real only after you confirm each order/.test(await p.textContent('#brKeys')),'eToro one-tap can be connected from Simple');
ok(errs.length===0,'no page errors: '+errs.join(' | '));
console.log(`assistant: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
