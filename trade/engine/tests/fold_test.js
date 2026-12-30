// First screen stays calm: "To do now" and Gap Radar are folders (one row + preview), a tap opens them and the choice is remembered; a SELL always shows
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const errs=[];const BV=(H.match(/const BUILD='([^']*)'/)||[])[1];
// fixed clock (WOLF_T0, see _offline.js): the five ideas are valid BUYs right now, on every machine and every day
const NOW=WOLF_T0,today=WOLF_SIG_D,at=new Date(NOW-3600e3).toISOString().slice(0,16).replace('T',' ');
const M={open:{ZZA:{kind:'stocks',sig_d:today,px:100,stop:85,tg:104},ZZB:{kind:'stocks',sig_d:today,px:50,stop:42.5},ZZC:{kind:'stocks',sig_d:today,px:20,stop:17},ZZD:{kind:'stocks',sig_d:today,px:10,stop:8.5},ZZE:{kind:'stocks',sig_d:today,px:5,stop:4.2}},closed:[],wk:{},intense:{open:null},start:today,mkt:{ok:true},view:{}};
const E0={at:new Date(NOW).toISOString(),n:1,items:{TWLO:{sym:'TWLO',px:170,lv:{},ft:{},tf:{},sig:{'4h':{state:'sell',px:170,last:{ev:'sell',why:'sell',buy_at:'2026-12-09 14:30',entry:181,at,px:170,r:-6}}}}}};
const RAD={at:new Date(NOW).toISOString(),ses:'reg',n:1032,items:[{k:'A',t:'SHOP',ref:146.2,rd:today,px:160.96,g:10.1,up:true,ses:'reg',at:new Date(NOW).toISOString()},{k:'B',t:'UAL',ref:100,rd:today,px:111,g:11,up:false,ses:'reg',at:new Date(NOW-6e5).toISOString()}],px:{},sent:[]};
const mk=async(o={})=>{const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await p.route(/version\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({v:BV})}));
 await wolfReady(p,{m4:o.m4||M,px:{ZZA:100,ZZB:50,ZZC:20,ZZD:10,ZZE:5,TWLO:170},elc:o.elc||undefined});await p.route(/data\/radar\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(RAD)}));
 if(o.elc)await p.route(/data\/live\.json/,r=>r.fulfill({contentType:'application/json',body:'{}'}));
 await p.addInitScript(([pos,more,bud])=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');if(pos)localStorage.setItem('wt_pos',pos);if(more)localStorage.setItem('wt_hmore','1');if(bud)localStorage.setItem('wt_budget',bud)},[o.pos||'',o.more||0,o.bud||'']);
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/'+(o.q||''),{waitUntil:'networkidle'});await p.waitForTimeout(2500);return p};
let p=await mk();
ok(await p.$eval('#mtb',e=>e.hidden),'To do now is closed on a fresh phone');
const hd=await p.$eval('#mth',e=>e.innerText.replace(/\s+/g,' '));ok(/(To do now|Nothing to do now|things? to look at)/.test(hd)&&/\d+ to sell · \d+ ready · \d+ waiting/.test(hd)&&/(BUY|WAIT) ZZ/.test(hd),'review 1358: row shows sell · ready · waiting and a preview: '+hd);
ok((await p.$$('#mth .pv span')).length<=2,'review v1.2/1358: at most 2 ideas previewed');
ok(await p.$eval('#mtc',e=>e.querySelectorAll('[data-card],[data-bought]').length===0||e.querySelector('[data-bought]').getBoundingClientRect().height===0),'closed folder shows no BUY card');
ok(await p.$('#radc')===null,'no Gap Radar card on a normal open (it comes with a Gap Radar alert)');
await p.click('#mth');await p.waitForTimeout(300);const nb0=(await p.$$('#mtc [data-bought]')).length,nAll=+(await p.$eval('#mth em',e=>e.textContent));
ok(await p.$eval('#mtb',e=>!e.hidden)&&nb0===nAll&&nAll>=1&&nAll<=2,'tap opens: the BUY cards counted on the row, at most 2 of the 5 valid ideas ('+nb0+' cards, row says '+nAll+')');
ok((await p.$$('#tnNote')).length===1,'the stop/target explanation is shown once, not on every card');
ok(!(await p.$('#mth .pv')),'no preview while open');
await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(2200);ok(await p.$eval('#mtb',e=>!e.hidden),'stays open after a restart (remembered)');
await p.click('#mth');await p.waitForTimeout(300);ok(await p.$eval('#mtb',e=>e.hidden),'tap closes it again');
// Gap Radar: opened from its alert (?radar=1) the folder is open; closed it shows a one-row preview; the choice is remembered
p=await mk({q:'?radar=1',more:1});ok(await p.$eval('#radb',e=>!e.hidden)&&(await p.$$('#radc [data-radrow]')).length===2,'?radar=1 opens the radar folder with both jumps');
ok(await p.$eval('#radc',e=>e.checkVisibility()),'the radar card is on screen (More folder open)');
await p.click('#radh');await p.waitForTimeout(300);ok(await p.$eval('#radb',e=>e.hidden)&&/2 jumps/.test(await p.textContent('#radh'))&&/SHOP \+10\.1%/.test(await p.textContent('#radh')),'Gap Radar closed with a preview');
await p.click('#radh');await p.waitForTimeout(300);ok(await p.$eval('#radb',e=>!e.hidden),'Gap Radar opens again');
// I bought from the radar opens the trade form (folder opens by itself)
await p.click('[data-radbuy^="SHOP|"]');await p.waitForTimeout(400);ok(await p.$eval('#mtb',e=>!e.hidden)&&await p.evaluate(()=>document.getElementById('ofT').value==='SHOP'),'radar "I bought" opens the folder with the form filled');
// a SELL is never hidden
p=await mk({elc:E0,m4:{open:{},closed:[],intense:{open:null},mkt:{ok:true}},pos:JSON.stringify({'TWLO|4h|2026-12-09 14:30':{px:181,amt:1000,ts:NOW}})});
ok(await p.$eval('#mtb',e=>e.hidden)&&/1 to sell/.test(await p.$eval('#mth',e=>e.innerText)),'a SELL is counted on the closed folder row');
await p.click('#mth');await p.waitForTimeout(300);ok(await p.$eval('#mtc [data-sold^="TWLO|"]',e=>e.checkVisibility()),'one tap shows the SELL row with its "I sold" button');
// with the assistant set up (budget saved) the SELL is the first answer on the screen, without any tap
p=await mk({elc:E0,m4:{open:{},closed:[],intense:{open:null},mkt:{ok:true}},pos:JSON.stringify({'TWLO|4h|2026-12-09 14:30':{px:181,amt:1000,ts:NOW}}),bud:JSON.stringify({amt:20000,pct:0.1})});
ok(await p.$eval('#asst',e=>e.checkVisibility()&&/sell\s+TWLO/i.test(e.innerText)),'a SELL is never hidden: the assistant shows it first');
// nothing to do
p=await mk({elc:{at:new Date(NOW).toISOString(),n:0,items:{}},m4:{open:{},closed:[],intense:{open:null},mkt:{ok:true}}});
const nt=await p.$eval('#mth',e=>e.innerText.replace(/\s+/g,' '));ok(await p.$eval('#mtb',e=>e.hidden)&&nt.length>8&&!/things to do/.test(nt),'nothing to do: one calm row: '+nt);
await p.click('#mth');await p.waitForTimeout(300);ok(await p.$eval('#mtb',e=>!e.hidden),'opens to the trades and the next check');
ok(errs.length===0,'no page errors: '+errs.join(' | '));
console.log(`folders: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
