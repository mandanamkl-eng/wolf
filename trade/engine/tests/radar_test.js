// Gap Radar card: shows the recent +8% jumps (newest first), BIG / comeback labels, stop -20% chip, "I bought" fills My trade form; empty and missing data are safe
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const errs=[];
const d0=new Date().toISOString().slice(0,10),old=new Date(Date.now()-9*864e5).toISOString().slice(0,10),ts=(h)=>new Date(Date.now()-h*36e5).toISOString().slice(0,19)+'Z';
let RAD={at:ts(0),ses:'pre',n:1003,items:[
 {k:'MOD|'+d0,t:'MOD',ref:204.57,rd:d0,px:253.05,g:23.7,up:true,ses:'pre',at:ts(1),news:'Modine wins a big AI cooling order'},
 {k:'CHWY|'+d0,t:'CHWY',ref:20.5,rd:d0,px:24.7,g:20.5,up:false,ses:'reg',at:ts(2)},
 {k:'ABC|'+d0,t:'ABC',ref:50,rd:d0,px:54.5,g:9,up:true,ses:'post',at:ts(0.5)},
 {k:'OLD|'+old,t:'OLD',ref:10,rd:old,px:12,g:20,up:true,ses:'reg',at:old+'T15:00:00Z'}],px:{},sent:[]};
const mk=async(url,rad,h)=>{const p=await (await b.newContext({viewport:{width:390,height:h||1600},serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']})).newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 const BV=(H.match(/const BUILD='([^']*)'/)||[])[1];await p.route(/version\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({v:BV})}));
 await p.route(/data\/px\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({at:'2099-01-01T00:00:00Z',ses:'reg',px:{MOD:253.05}})}));   // latest price = jump price here, so the -20% stop is fixed (audit W09 uses the latest price)
 await p.route(/data\/radar\.json/,r=>rad===null?r.fulfill({status:404,body:'no'}):r.fulfill({contentType:'application/json',body:JSON.stringify(rad)}));
 await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1')});
 await p.goto(url,{waitUntil:'networkidle'});await p.waitForTimeout(2500);return p};
let p=await mk('https://mandanamkl-eng.github.io/wolf/trade/?radar=1',RAD);
const rows=await p.$$eval('#radc [data-radrow]',x=>x.map(e=>e.dataset.radrow));
ok(rows.join()==='ABC,MOD,CHWY','newest first, older than 6 days hidden: '+rows.join());
let tx=await p.textContent('#radc');
ok(/MOD\s*\+23\.7%\s*BIG/.test(tx),'MOD +23.7% BIG');ok(/coming back from a fall/.test(await p.textContent('[data-radrow="CHWY"]')),'CHWY marked comeback');
ok(/Modine wins/.test(tx),'news shown');ok(/1,003 stocks watched/.test(tx),'stock count');ok(/after hours/.test(await p.textContent('[data-radrow="ABC"]')),'ABC after hours');
const st=await p.$eval('[data-radrow="MOD"] .cpy',e=>e.dataset.cp);ok(Math.abs(+st-202.44)<0.01,'stop chip = -20%: '+st);
await p.click('[data-radrow="MOD"] .cpy');await p.waitForTimeout(150);ok(Math.abs(+(await p.evaluate(()=>navigator.clipboard.readText()))-202.44)<0.01,'stop copied');
await p.click('[data-radbuy^="MOD|"]');await p.waitForTimeout(400);
const f=await p.evaluate(()=>({t:document.getElementById('ofT')&&document.getElementById('ofT').value,px:document.getElementById('ofP')&&document.getElementById('ofP').value,sl:document.getElementById('ofSL')&&document.getElementById('ofSL').value}));ok(f.t==='MOD'&&+f.px===253.05&&+f.sl===20,'I bought fills My trade form: '+JSON.stringify(f));
await p.click('#ofS');await p.waitForTimeout(400);ok(await p.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('wt_pos')||'{}')).some(o=>o.own&&o.t==='MOD'&&o.px===253.05&&o.sl===20)),'saved as own trade with stop 20%');
// live update: new jump appears without reload
RAD=JSON.parse(JSON.stringify(RAD));RAD.at=ts(-0.01);RAD.items.push({k:'NEW|'+d0,t:'NEW',ref:10,rd:d0,px:11.2,g:12,up:true,ses:'reg',at:ts(0)});
await p.unroute(/data\/radar\.json/);await p.route(/data\/radar\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(RAD)}));
await p.waitForFunction(()=>!!document.querySelector('[data-radrow="NEW"]'),null,{timeout:70000}).catch(()=>{});ok(!!(await p.$('[data-radrow="NEW"]')),'new jump shows up by itself');
// alert link scrolls to the card
p=await mk('https://mandanamkl-eng.github.io/wolf/trade/?radar=1',RAD,700);await p.waitForTimeout(800);
ok(await p.evaluate(()=>{const r=document.getElementById('radc').getBoundingClientRect();return r.top>-5&&r.top<200}),'?radar=1 scrolls to the radar');
// the card is held in its place while the page fills in, but never against the reader
p=await mk('https://mandanamkl-eng.github.io/wolf/trade/?radar=1',RAD,700);await p.evaluate(()=>showAt('radc'));await p.evaluate(()=>{document.querySelector('.wrap').insertAdjacentHTML('afterbegin','<div style="height:600px"></div>')});await p.waitForTimeout(900);ok(await p.evaluate(()=>Math.abs(document.getElementById('radc').getBoundingClientRect().top)<200),'something above grows by 600 px: the card stays in sight');
// at rest = the same place in 4 looks in a row, 100 ms apart (a wheel scroll glides, longer on a slow machine)
const rest=async()=>{let l=null,k=0;while(k<4){const y=await p.evaluate(()=>scrollY);k=y===l?k+1:0;l=y;await p.waitForTimeout(100)}return l};
await p.evaluate(()=>showAt('radc'));const y0=await p.evaluate(()=>scrollY);await p.mouse.move(200,300);await p.mouse.wheel(0,-900);await p.waitForFunction(y=>scrollY<y-100,y0);const y1=await rest();await p.waitForTimeout(1200);const y2=await p.evaluate(()=>scrollY);ok(Math.abs(y2-y1)<5&&y1<y0-100,'the reader scrolls away: the page does not pull back '+[y0,y1,y2]);
await p.evaluate(()=>{showAt('radc')});await p.waitForTimeout(500);const y3=await p.evaluate(()=>{const y=scrollY;scrollTo(0,0);return y});await p.waitForTimeout(1200);ok(y3>200&&await p.evaluate(()=>scrollY)<5,'a scroll without touch or wheel (iPhone top bar): not pulled back either '+y3);
ok(!(await p.evaluate(()=>location.hash)),'no symbol opened from the radar link');
// empty and missing
p=await mk('https://mandanamkl-eng.github.io/wolf/trade/?radar=1',{at:ts(0),n:1000,items:[]});ok(/No \+8% jump/.test(await p.textContent('#radc')),'empty state');
p=await mk('https://mandanamkl-eng.github.io/wolf/trade/?radar=1',null);ok(!(await p.$('#radc')),'no radar file: no card');
// pro + advanced views show it too
for(const lv of ['adv','pro']){p=await mk('https://mandanamkl-eng.github.io/wolf/trade/?radar=1',RAD);await p.evaluate(l=>{localStorage.setItem('wt_lvl',l)},lv);await p.reload({waitUntil:'networkidle'});await p.waitForSelector('#radc',{timeout:15000}).catch(()=>{});ok(!!(await p.$('#radc')),'radar in '+lv)}
ok(errs.length===0,'no page errors: '+errs.join(' | '));
console.log(`radar: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
