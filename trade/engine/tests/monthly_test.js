// Monthly Review (22 Dec 2026): own data only, unknown results stay unknown, few trades say so, CSV export, no promise of profit.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2],'utf8');const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:true});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await wolfReady(p,{px:{},clock:true,elc:false});await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1');
  const now=Date.now(),mk=(i,r,pnl,amt)=>({id:'D'+i,t:'ZZ'+i,ts:now-i*864e5,r,pnl,amt,cur:'$'});localStorage.setItem('wt_done',JSON.stringify([mk(0.3,3,null,null),mk(40,10,100,1000)]));
  localStorage.setItem('wt_pp_NVDA',JSON.stringify([{at:now-2*864e5,px:100,v:'HOLD'}]))});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2500);
// Actual manual sale path. Never enable broker access or submit an order.
for(const [name,sale] of [['ZZ_GAIN',105],['ZZ_LOSS',88]]){
 await p.evaluate(([name])=>{const pid='own|'+name+'|fixture';__wt.POS[pid]={t:name,own:true,px:100,amt:1000,cur:'$',ts:Date.now()};askSold(pid)},[name]);
 await p.fill('#mtP',String(sale));await p.click('#mtS');await p.waitForSelector('#svdX');await p.click('#svdX');await p.waitForFunction(()=>!document.getElementById('sheet'));
}
const r=await p.evaluate(()=>{mrOpen(0);const t=document.getElementById('sheet').innerText.replace(/\s+/g,' ');return {t,d:(()=>{const d=mrData(0);return {n:d.xs.length,kn:d.kn.length,unk:d.unk,sum:d.groups.USD}})()}});
ok(r.d.n===3&&r.d.kn===2&&r.d.unk===1&&Math.abs(r.d.sum-(-70))<1e-6,'only this month counted; unknown result kept apart: '+JSON.stringify(r.d));
ok(/too few to conclude/.test(r.t),'few trades: says too few to conclude');
ok(/no known money result/.test(r.t),'unknown result named, not counted as 0');
ok(/Average win \+4\.0%/.test(r.t)&&/average loss −12\.0%/.test(r.t)&&/Losses were much bigger than wins/.test(r.t),'honest comment on loss size: '+r.t.slice(0,400));
ok(/Saved Passports · current price comparison/.test(r.t)&&/NVDA/.test(r.t),'stamps shown with real price change');
ok(/No promise of profit/.test(r.t)&&!/guarantee|will profit/i.test(r.t),'no promise of profit');
ok(!/undefined|NaN/.test(r.t),'no undefined/NaN');
const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#mrCsv')]);const csv=fs.readFileSync(await dl.path(),'utf8');ok(/^"date","symbol"/.test(csv)&&/unknown/.test(csv)&&csv.split('\n').length===4&&csv.includes('"USD","5","50"')&&csv.includes('"USD","-12","-120"'),'CSV export has header and 3 rows, unknown marked: '+csv.slice(0,120));
await p.click('[data-mr="1"]');ok(/No finished trade of yours this month|Finished/.test(await p.innerText('#sheet')),'previous month opens');
await p.click('#mrX');ok(await p.evaluate(()=>!document.getElementById('sheet')),'closes');
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`monthly: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
