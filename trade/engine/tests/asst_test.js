// WOLF assistant: asks the money and the plan once, then one sentence a day (buy X with Y / sell X / nothing), money per trade on the BUY card and in the buy question, half in a weak market
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2],'utf8');const b=await chromium.launch();const errs=[];const BV=(H.match(/const BUILD='([^']*)'/)||[])[1];
const today=new Date().toISOString().slice(0,10),at=new Date(Date.now()-3600e3).toISOString().slice(0,16).replace('T',' ');
const M=(half)=>({open:{EL:{kind:'stocks',sig_d:today,px:110,stop:93.5,tg:114.2,half}},closed:[],wk:{},intense:{open:null},start:today,mkt:{ok:!half,half},view:{}});
const EMPTY={at:new Date().toISOString(),n:1,items:{SPY:{sym:'SPY',px:600,lv:{},ft:{},tf:{},sig:{}}}}; // trust brief: an empty price file now counts as a data failure
const mk=async(o)=>{const p=await (await b.newContext({viewport:{width:390,height:900},serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await p.route(/version\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({v:BV})}));
 await p.route(/data\/m4\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(o.m4)}));await p.route(/data\/elc\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(o.elc||EMPTY)}));await p.route(/data\/(live|px)\.json/,r=>r.fulfill({contentType:'application/json',body:'{}'}));
 await p.addInitScript(i=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');for(const [k,v] of Object.entries(i))localStorage.setItem(k,v)},o.ls||{});
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2500);return p};
// first visit: the questions
let p=await mk({m4:M(false)});await p.click('.tdex summary');await p.click('#tdMy');await p.waitForTimeout(300);let t=await p.textContent('#asst');   // trust brief: a worked example comes before the money questionok(/How much money do you want to use for trading/.test(t),'asks the money first');
await p.click('#asN');ok(await p.$eval('#asA',e=>e.style.borderColor!==''),'empty amount is not accepted');
await p.click('[data-acur="NOK"]');await p.fill('#asA','20000');await p.click('#asN');await p.waitForTimeout(200);
t=await p.textContent('#asst');ok(/How careful should I be/.test(t)&&/About 1 000 NOK in each trade/.test(t)&&/About 2 000 NOK in each trade \(10%\)/.test(t),'second question with amounts in kr: '+t.replace(/\s+/g,' ').slice(0,160));
await p.click('[data-apct="0.10"]');await p.waitForTimeout(300);
t=await p.textContent('#asst');ok(/(Wait for the open\. EL · 2 000 NOK|Idea to review: EL\. Example amount 2 000 NOK\.)/.test(t)&&/Stop 93\.5/.test(t)&&/Reference \(EMA 20, moves\) 114\.2/.test(t),'day answer: buy EL with 2 000 kr: '+t.replace(/\s+/g,' ').slice(0,120));
ok(/My money\s*20 000 NOK/.test(t)&&/In trades\s*0 NOK/.test(t),'money boxes');
ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('wt_budget')).amt===20000&&localStorage.getItem('wt_cur')==='NOK'),'saved on this phone');
ok(/Example amount 2 000 NOK/.test(await p.$eval('[data-card^="EL|"]',e=>e.innerText)),'BUY card shows the money');
await p.click('[data-card^="EL|"] [data-bought]');await p.waitForTimeout(400);ok(await p.$eval('#mtA',e=>+e.value===2000),'buy question is filled with 2000');
await p.click('#mtY');await p.waitForTimeout(500);t=await p.textContent('#asst');ok(/No new idea to review/.test(t)&&/In trades\s*2 000 NOK/.test(t),'after buying: nothing to do, 2 000 kr in trades');
await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(2000);ok(/No new idea to review/.test(await p.textContent('#asst')),'remembered after a restart');
await p.click('#asC');await p.waitForTimeout(200);ok(await p.$eval('#asA',e=>+e.value===20000),'change: starts again with the saved amount');
// weak market: half
p=await mk({m4:M(true),ls:{wt_cur:'kr',wt_budget:JSON.stringify({amt:20000,pct:0.1})}});t=await p.textContent('#asst');
ok(/Wait for the open\. EL · 1 000 kr/.test(t)&&/already includes the half-size reduction/.test(t),'weak market: half (1 000 kr)');ok(/Example amount 1 000 kr.*reduction already included/.test(await p.$eval('[data-card^="EL|"]',e=>e.innerText)),'BUY card: half');
// careful plan, dollars, rounding
p=await mk({m4:M(false),ls:{wt_cur:'$',wt_budget:JSON.stringify({amt:3333,pct:0.05})}});ok(/EL · \$167/.test(await p.textContent('#asst')),'careful 5% of $3,333 = $167 (rounded down, never up): '+(await p.textContent('#asst')).replace(/\s+/g,' ').slice(0,60));
// a SELL comes first
const E={at:new Date().toISOString(),n:1,items:{TWLO:{sym:'TWLO',px:165,lv:{},ft:{},tf:{},sig:{'30m':{state:'sell',px:165,last:{ev:'sell',why:'time',buy_at:'2026-12-09 14:30',entry:181,at,px:165,r:-8}}}}}};
p=await mk({m4:M(false),elc:E,ls:{wt_budget:JSON.stringify({amt:2000,pct:0.1}),wt_pos:JSON.stringify({'TWLO|30m|2026-12-09 14:30':{px:181,amt:200,ts:Date.now()}})}});
ok(/Sell TWLO now\./.test(await p.textContent('#asst')),'a SELL is the answer of the day');
// nothing at all
p=await mk({m4:{open:{},closed:[],intense:{open:null},mkt:{ok:true}},ls:{wt_budget:JSON.stringify({amt:2000,pct:0.1})}});ok(/No new idea to review/.test(await p.textContent('#asst')),'quiet day');
// skipped buy is not proposed
p=await mk({m4:M(false),ls:{wt_budget:JSON.stringify({amt:2000,pct:0.1}),wt_skip:JSON.stringify({['EL|m4|'+today]:Date.now()})}});ok(/No new idea to review/.test(await p.textContent('#asst')),'a skipped BUY is not proposed');
// level 2: eToro one-tap offered on every level
p=await mk({m4:M(false),ls:{wt_lvl:'beg'}});await p.evaluate(()=>brokerSheet());await p.waitForTimeout(300);ok(await p.evaluate(()=>{const k=document.getElementById('brKeys');return !k||k.hidden||getComputedStyle(k).display==='none'}),'eToro one-tap is not offered in the pilot (ORDER_SUBMIT=false)');
ok(errs.length===0,'no page errors: '+errs.join(' | '));
console.log(`assistant: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
