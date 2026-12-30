// 30m paused: no new 30m BUY cards in "To do now"; a 30m trade already bought stays (with its SELL button)
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const errs=[];
const now=new Date(),at=new Date(now-3600e3).toISOString().slice(0,16).replace('T',' ');
const E={at:now.toISOString(),n:3,items:{AAA:{sym:'AAA',px:100,lv:{},ft:{},tf:{},sig:{'30m':{state:'buy',px:100,stop:90,last:{ev:'buy',at,px:100}}}},
 BBB:{sym:'BBB',px:50,lv:{},ft:{},tf:{},sig:{'4h':{state:'buy',px:50,stop:45,last:{ev:'buy',at,px:50}}}},
 TWLO:{sym:'TWLO',px:180,lv:{},ft:{},tf:{},sig:{'30m':{state:'hold',px:180,entry:181,stop:163,last:{ev:'buy',at:'2026-12-09 14:30',px:181}}}}}};
const p=await (await b.newContext({viewport:{width:390,height:1400},serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.route(/data\/elc\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(E)}));
await p.route(/data\/live\.json/,r=>r.fulfill({contentType:'application/json',body:'{}'}));
await p.route(/data\/px\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({at:now.toISOString(),px:{BBB:50}})}));   // an empty price file is a missing part: then WOLF names no Buy
await p.route(/data\/m4\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({open:{},closed:[],intense:{open:null},mkt:{ok:true}})}));
await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');localStorage.setItem('wt_pos',JSON.stringify({'TWLO|30m|2026-12-09 14:30':{px:181,amt:1000,ts:Date.now()}}))});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2500);
const bought=await p.$$eval('#mtc [data-bought]',x=>x.map(e=>e.dataset.bought));
ok(!bought.some(k=>k.includes('|30m|')),'no 30m BUY card: '+bought.join(','));
ok(bought.some(k=>k.startsWith('BBB|4h|')),'4h BUY card still shown');
ok(!!(await p.$('#mtc [data-sold^="TWLO|30m|"]')),'TWLO (30m, already bought) still in My trades');
ok(errs.length===0,'no page errors '+errs.join('|'));
console.log(`pause 30m: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
