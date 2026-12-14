// First screen stays calm: "To do now" and Gap Radar are folders (one row + preview), a tap opens them and the choice is remembered; a SELL always shows
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2],'utf8');const b=await chromium.launch();const errs=[];const BV=(H.match(/const BUILD='([^']*)'/)||[])[1];
const today=new Date().toISOString().slice(0,10),at=new Date(Date.now()-3600e3).toISOString().slice(0,16).replace('T',' ');
const M={open:{ZZA:{kind:'stocks',sig_d:today,px:100,stop:85,tg:104},ZZB:{kind:'stocks',sig_d:today,px:50,stop:42.5},ZZC:{kind:'stocks',sig_d:today,px:20,stop:17},ZZD:{kind:'stocks',sig_d:today,px:10,stop:8.5},ZZE:{kind:'stocks',sig_d:today,px:5,stop:4.2}},closed:[],wk:{},intense:{open:null},start:today,mkt:{ok:true},view:{}};
const E0={at:new Date().toISOString(),n:1,items:{TWLO:{sym:'TWLO',px:170,lv:{},ft:{},tf:{},sig:{'4h':{state:'sell',px:170,last:{ev:'sell',why:'sell',buy_at:'2026-12-09 14:30',entry:181,at,px:170,r:-6}}}}}};
const RAD={at:new Date().toISOString(),ses:'reg',n:1032,items:[{k:'A',t:'SHOP',ref:146.2,rd:today,px:160.96,g:10.1,up:true,ses:'reg',at:new Date().toISOString()},{k:'B',t:'UAL',ref:100,rd:today,px:111,g:11,up:false,ses:'reg',at:new Date(Date.now()-6e5).toISOString()}],px:{},sent:[]};
const mk=async(o={})=>{const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await p.route(/version\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({v:BV})}));
 await p.route(/data\/m4\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(o.m4||M)}));await p.route(/data\/radar\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(RAD)}));
 if(o.elc){await p.route(/data\/elc\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(o.elc)}));await p.route(/data\/(live|px)\.json/,r=>r.fulfill({contentType:'application/json',body:'{}'}))}
 await p.addInitScript(pos=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_lvl','adv');if(pos)localStorage.setItem('wt_pos',pos)},o.pos||'');
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/'+(o.q||''),{waitUntil:'networkidle'});await p.waitForTimeout(2500);return p};
let p=await mk();
ok(await p.$eval('#mtb',e=>e.hidden),'To do now is closed on a fresh phone');
const hd=await p.$eval('#mth',e=>e.innerText.replace(/\s+/g,' '));ok(/Needs review/.test(hd)&&/ideas to review/.test(hd)&&/(WAIT|IDEA) ZZ/.test(hd)&&/more/.test(hd),'row shows the count and a preview: '+hd);
ok((await p.$$('#mth .pv span')).length===5,'4 previews + "more"');
ok(await p.$eval('#mtc',e=>e.getBoundingClientRect().height<170),'closed folder is small');
ok(await p.$eval('#radb',e=>e.hidden)&&/2 jumps/.test(await p.textContent('#radh'))&&/SHOP \+10\.1%/.test(await p.textContent('#radh')),'Gap Radar closed with a preview');
ok(await p.evaluate(()=>document.getElementById('radc').getBoundingClientRect().top<innerHeight*2),'Gap Radar row is close below');
await p.click('#mth');await p.waitForTimeout(300);const nb0=(await p.$$('#mtc [data-bought]')).length,nAll=+(await p.$eval('#mth em',e=>e.textContent));
ok(await p.$eval('#mtb',e=>!e.hidden)&&nb0===3&&(await p.textContent('#mtMore')).includes('Show '+(nAll-3)+' more'),'tap opens: 3 BUY cards and "Show '+(nAll-3)+' more"');
{const hh=await p.$eval('#mtc [data-card]',e=>e.getBoundingClientRect().height);ok(hh<200,'compact idea card (now also shows rule version + entry window): '+hh)};ok((await p.$$('#tnNote')).length===1,'the stop/target explanation is shown once, not on every card');
await p.click('#mtMore');await p.waitForTimeout(300);ok((await p.$$('#mtc [data-bought]')).length===nAll&&!(await p.$('#mtMore')),'Show more opens the rest ('+nAll+')');
ok(!(await p.$('#mth .pv')),'no preview while open');
await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(2200);ok(await p.$eval('#mtb',e=>!e.hidden),'stays open after a restart (remembered)');
await p.click('#mth');await p.waitForTimeout(300);ok(await p.$eval('#mtb',e=>e.hidden),'tap closes it again');
await p.click('#radh');await p.waitForTimeout(300);ok(await p.$eval('#radb',e=>!e.hidden)&&(await p.$$('#radc [data-radrow]')).length===2,'Gap Radar opens');
// I bought from the radar opens the trade form (folder opens by itself)
await p.click('[data-radbuy^="SHOP|"]');await p.waitForTimeout(400);ok(await p.$eval('#mtb',e=>!e.hidden)&&await p.evaluate(()=>document.getElementById('ofT').value==='SHOP'),'radar "I bought" opens the folder with the form filled');
// a SELL is never hidden
p=await mk({elc:E0,m4:{open:{},closed:[],intense:{open:null},mkt:{ok:true}},pos:JSON.stringify({'TWLO|4h|2026-12-09 14:30':{px:181,amt:1000,ts:Date.now()}})});
ok(await p.$eval('#mtb',e=>e.hidden)&&await p.$eval('#mtc [data-sold^="TWLO|"]',e=>e.offsetParent!==null),'a SELL is shown above the closed folder');ok(await p.$eval('#mtc .sc',e=>e.getBoundingClientRect().height<90),'compact SELL row');
// nothing to do
p=await mk({elc:{at:new Date().toISOString(),n:0,items:{}},m4:{open:{},closed:[],intense:{open:null},mkt:{ok:true}}});
const nt=await p.$eval('#mth',e=>e.innerText.replace(/\s+/g,' '));ok(await p.$eval('#mtb',e=>e.hidden)&&nt.length>8&&!/things to do/.test(nt),'nothing to do: one calm row: '+nt);
await p.click('#mth');await p.waitForTimeout(300);ok(await p.$eval('#mtb',e=>!e.hidden),'opens to the trades and the next check');
// alert link opens the radar
p=await mk({q:'?radar=1'});ok(await p.$eval('#radb',e=>!e.hidden),'?radar=1 opens the radar folder');await p.click('#radh');await p.waitForTimeout(300);ok(await p.$eval('#radb',e=>e.hidden),'and it can be closed');
ok(errs.length===0,'no page errors: '+errs.join(' | '));
console.log(`folders: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
