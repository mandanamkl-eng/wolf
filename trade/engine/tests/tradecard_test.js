// BUY card keeps buy / stop / target on screen (copyable) until "I bought" or "Not this time"; held trades keep them too; WOLF Swing first
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8')
 /* made-up symbols have no candles, so the second price source is given here; the real check is tested in science_release_test.js */
 .replace('function sourceCheck(t){','function sourceCheck(t){if(/^(TEST|ZZT|ZZQ)$/.test(t))return {ok:true,fixture:true};');const b=await chromium.launch();const T0=Date.parse('2026-12-17T14:50:00Z');   // fixed clock: a Thursday, inside the 30-min entry window (review 1358: a signal of today waits for the next open)
const errs=[];
const today=new Date(T0).toISOString().slice(0,10);
const M={open:{ZZT:{kind:'stocks',sig_d:'2026-12-16',px:100,stop:85,tg:104.5},ZZQ:{kind:'stocks',sig_d:'2026-12-16',px:50,stop:42.5}},closed:[],wk:{},intense:{open:null},start:today,mkt:{ok:true},view:{ZZQ:{px:50,e20:53.2}}};
const ctx=await b.newContext({viewport:{width:390,height:1400},serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});
await ctx.clock.install({time:T0});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await p.route(/data\/px\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({at:'2026-12-17T14:48:00Z',ses:'reg',px:{ZZT:100,ZZQ:50}})}));   // live price so the BUY is valid (audit W05)
  await p.route(/data\/elc\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({at:new Date(T0-600e3).toISOString(),n:0,items:{}})}));   // engine file older than the price file
await p.route(/data\/m4\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(M)}));
await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2500);
const cards=await p.$$eval('#mtc [data-bought]',x=>x.map(b=>b.dataset.bought));
ok(cards[0]&&cards[0].startsWith('ZZ'),'WOLF Swing BUY cards come first: '+cards.slice(0,3).join(','));
const card=t=>p.evaluateHandle(t=>[...document.querySelectorAll('#mtc [data-bought]')].find(b=>b.dataset.bought.startsWith(t+'|')).closest('[data-card]'),t);
let c=await card('ZZT');let tx=await c.evaluate(e=>e.innerText);
ok(/Signal price ≈\s*100/.test(tx)&&/Stop(\s*\([^)]*\))?\s*85/.test(tx)&&/Target(\s*\([^)]*\))?\s*104\.5/.test(tx),'ZZT card: buy 100, stop 85, target 104.5 | '+tx.replace(/\s+/g,' ').slice(0,120));
c=await card('ZZQ');tx=await c.evaluate(e=>e.innerText);ok(/Target(\s*\([^)]*\))?\s*53\.2/.test(tx),'old trade without tg: target from EMA 20 now (53.2)');
// copy
await (await (await card('ZZT')).$('.cpy[data-cp="85"]')).click();await p.waitForTimeout(150);ok(await p.evaluate(()=>navigator.clipboard.readText())==='85','stop copied: 85');
// leave and come back: still there
await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(2000);ok((await p.$$('#mtc [data-bought^="ZZT|"]')).length===1,'card still there after restart');
// buy question shows the same numbers
await p.click('#mtc [data-bought^="ZZT|"]');await p.waitForTimeout(400);tx=await p.textContent('#sheet');ok(/Stop(\s*\([^)]*\))?\s*85/.test(tx)&&/Target(\s*\([^)]*\))?\s*104\.5/.test(tx),'buy question shows the numbers');
// Not this time hides it for good
await p.click('#mtN');await p.waitForTimeout(400);ok((await p.$$('#mtc [data-bought^="ZZT|"]')).length===0,'Not this time hides the card');
await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(2000);ok((await p.$$('#mtc [data-bought^="ZZT|"]')).length===0,'stays hidden after restart');
// ✕ on the card also hides; I bought keeps the numbers in My trades
await p.click('#mtc [data-skip^="ZZQ|"]').catch(()=>{});await p.waitForTimeout(300);ok((await p.$$('#mtc [data-bought^="ZZQ|"]')).length===0,'✕ hides the card');
await p.evaluate(()=>{localStorage.removeItem('wt_skip');localStorage.setItem('wt_pos',JSON.stringify({['ZZQ|m4|2026-12-16']:{px:50.4,amt:200,ts:Date.now()}}))});
await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(2000);
const held=await p.evaluate(()=>{const b=document.querySelector('#mtc [data-sold^="ZZQ|"]');return b?b.parentElement.innerText:''});ok(/Bought\s*50\.4/.test(held)&&/Stop\s*42\.5/.test(held)&&/Target(\s*\([^)]*\))?\s*53\.2/.test(held),'held trade keeps bought / stop / target | '+held.replace(/\s+/g,' ').slice(0,120));
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`trade card: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
