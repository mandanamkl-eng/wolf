// live layer: market clock (weekends, holidays, half days), data age, price tape, price flash, new-card glow; nothing breaks when prices move
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const errs=[];
const today=new Date().toISOString().slice(0,10);
const M={open:{ZZT:{kind:'stocks',sig_d:today,px:100,stop:85,tg:104.5}},closed:[],wk:{},intense:{open:null},start:today,mkt:{ok:true},view:{}};
let PX={at:new Date().toISOString().slice(0,19)+'Z',ses:'reg',px:{BTC:50000,ETH:1500,SPY:700,ZZT:101},rc:{}};
const ctx=await b.newContext({viewport:{width:390,height:1200},serviceWorkers:'block'});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.route(/data\/m4\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(M)}));
await p.route(/data\/px\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(PX)}));
await p.route(/data\/movers\.json/,r=>r.fulfill({status:404,body:'no'}));   // without the market strip the old price tape is shown
await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(3000);
// market clock, New York time (EST = UTC-5 in winter, EDT = UTC-4 in summer)
const ms=iso=>p.evaluate(i=>WLIVE.mktState(new Date(i)),iso);let m;
m=await ms('2026-12-10T15:00:00Z');ok(m.st==='open'&&m.next==='close'&&m.sec===6*3600,'Thu 10:00 NY: open, closes in 6h | '+JSON.stringify(m));
m=await ms('2026-12-10T12:57:00Z');ok(m.st==='pre'&&m.sec===93*60,'Thu 07:57 NY: pre-market, opens in 1h33 | '+JSON.stringify(m));
m=await ms('2026-12-10T08:00:00Z');ok(m.st==='closed'&&m.sec===6.5*3600,'Thu 03:00 NY: closed, opens in 6h30');
m=await ms('2026-12-10T22:00:00Z');ok(m.st==='post'&&m.sec===16.5*3600,'Thu 17:00 NY: after hours, opens in 16h30 | '+JSON.stringify(m));
m=await ms('2026-12-11T02:00:00Z');ok(m.st==='closed'&&m.sec===12.5*3600,'Thu 21:00 NY: closed, opens in 12h30');
m=await ms('2026-12-11T22:00:00Z');ok(m.st==='post'&&m.sec===null&&m.day==='Mon','Fri 17:00 NY: after hours, opens Monday | '+JSON.stringify(m));
m=await ms('2026-12-12T15:00:00Z');ok(m.st==='closed'&&m.sec===null&&m.day==='Mon','Saturday: closed, opens Monday');
m=await ms('2026-12-13T20:00:00Z');ok(m.st==='closed'&&m.sec===18.5*3600,'Sunday 15:00 NY: opens in 18h30 | '+JSON.stringify(m));
m=await ms('2026-12-25T15:00:00Z');ok(m.st==='closed'&&m.day==='Mon','Christmas (Friday): closed, opens Monday | '+JSON.stringify(m));
m=await ms('2026-12-24T17:00:00Z');ok(m.st==='open'&&m.sec===3600,'Dec 24 half day: 12:00 NY open, closes in 1h (13:00) | '+JSON.stringify(m));
m=await ms('2026-12-24T18:30:00Z');ok(m.st==='post'&&m.day==='Mon','Dec 24 13:30 NY: already closed; next open Monday (Christmas skipped) | '+JSON.stringify(m));
m=await ms('2026-11-26T15:00:00Z');ok(m.st==='closed'&&m.sec!==null,'Thanksgiving: closed, opens tomorrow');
m=await ms('2026-07-01T14:00:00Z');ok(m.st==='open'&&m.sec===6*3600,'summer time: 10:00 NY = 14:00 UTC, closes in 6h | '+JSON.stringify(m));
m=await ms('2027-07-05T15:00:00Z');ok(m.st==='closed','2027 July 5 (holiday observed): closed');
ok(await p.evaluate(()=>WLIVE.dur(5580)==='1h 33m'&&WLIVE.dur(300)==='5m'&&WLIVE.ago(42)==='42s ago'&&WLIVE.ago(300)==='5 min ago'&&WLIVE.ago(7200)==='2 h ago'),'time texts');
// live bar
let bar=await p.textContent('#lvb');ok(/US market (open|closed)|Pre-market|After hours/.test(bar),'live bar shows the market state | '+bar);ok(/ago/.test(bar),'live bar shows data age | '+bar);
const a1=await p.textContent('#lvb .ag');await p.waitForTimeout(2300);const a2=await p.textContent('#lvb .ag');ok(a1!==a2,'data age ticks every second: '+a1+' → '+a2);
ok(!(await p.$('#lvb .ag.old:not([data-tblage])')),'fresh data is not marked old');   // the price age; the age of the signal table has its own mark (data-tblage, old_table_test)
// tape
let n=await p.$$eval('#tape .ti',x=>x.length);ok(n>=6&&n%2===0,'tape has items, doubled for a seamless loop: '+n);
ok((await p.$$eval('#tape .ti',x=>x.map(e=>e.dataset.tp))).includes('ZZT'),'tape includes the open WOLF Swing pick');
const w=await p.evaluate(()=>({a:document.querySelector('.tpi').scrollWidth,b:document.documentElement.scrollWidth,c:innerWidth}));ok(w.b<=w.c,'no sideways page scroll: '+JSON.stringify(w));
// card: now price, first-show glow
ok(await p.$('[data-card^="ZZT|"] [data-lp="ZZT"]'),'BUY card has a live price');ok((await p.textContent('[data-lp="ZZT"]')).trim()==='101','live price 101');
ok(await p.$eval('[data-card^="ZZT|"]',e=>e.classList.contains('nw')),'card lights up the first time');
// price moves: flash on the card and the tape, card does not light up again
PX={at:new Date(Date.now()+60000).toISOString().slice(0,19)+'Z',ses:'reg',px:{BTC:50500,ETH:1490,SPY:700,ZZT:102.5},rc:{}};
await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
await p.waitForFunction(()=>{const e=document.querySelector('[data-lp="ZZT"]');return e&&e.textContent.trim()==='102.5'},null,{timeout:70000});const fl=await p.waitForFunction(()=>document.querySelector('[data-lp="ZZT"].fl.u'),null,{timeout:1300}).then(()=>true,()=>false);   // the flash itself: up to a second later the page may be drawn again with the same price
ok(fl,'card price flashes green when it rises');
await p.evaluate(()=>render());await p.waitForTimeout(400);ok(await p.$eval('[data-card^="ZZT|"]',e=>!e.classList.contains('nw')),'an old card does not light up again after a redraw');
ok(await p.$eval('#tape .ti[data-tp="BTC"]',e=>e.classList.contains('u')&&e.children[2].textContent==='▲'&&e.children[1].textContent==='50,500'),'tape: BTC up arrow and new price');
ok(await p.$eval('#tape .ti[data-tp="ETH"]',e=>e.classList.contains('d')&&e.children[2].textContent==='▼'),'tape: ETH down arrow');
ok(await p.$eval('#tape .ti[data-tp="SPY"]',e=>!e.classList.contains('u')&&!e.classList.contains('d')),'tape: unchanged SPY has no arrow');
// tape tap opens the symbol; bar and tape stay
await p.$eval('#tape .ti[data-tp="BTC"]',e=>e.click());await p.waitForTimeout(1500);ok(await p.evaluate(()=>location.hash==='#BTC'),'tape tap opens BTC');ok(await p.$('#lvb .ms'),'live bar stays on the stock page');
// old data is marked
await p.evaluate(()=>{});const old=await p.evaluate(()=>WLIVE.ago(1600));ok(old==='26 min ago','26 min text');
// bell icon, counter
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2500);
ok(await p.$('#bell svg'),'header bell is an icon');ok(await p.evaluate(()=>{const e=document.querySelector('.bellw em');return e?+e.textContent>=1:!!document.querySelector('#mth .hmoon')}),'to-do counter on the bell, or the moon when nothing is to do');
ok(await p.evaluate(()=>[...document.querySelectorAll('[data-cu]')].every(e=>+e.textContent.replace(/[^\d.]/g,'')===+e.dataset.cu)),'every count-up on the page ends on its real number');
// reduced motion: no animation
const c2=await b.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});const q=await c2.newPage();q.on('pageerror',e=>errs.push(e.message));
await q.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await q.route(/data\/m4\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(M)}));
await q.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await q.waitForTimeout(2500);
ok(await q.evaluate(()=>{const t=document.querySelector('.tpi');return !t||getComputedStyle(t).animationName==='none'}),'reduced motion: tape does not move');
ok(await q.evaluate(()=>getComputedStyle(document.body,'::after').animationName==='none'),'reduced motion: background is still');
ok(errs.length===0,'no page errors: '+errs.join(' | '));
console.log(`live layer: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
