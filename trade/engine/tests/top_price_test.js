// 25 Dec 2026 (readers C9, code review 18): the price at the top of a stock or coin page must be in sight, never folded behind an info sign.
// A main-list stock, a stock from the wider list (stand-in: NVDA's data under the name GOOG) and a coin, in five market states, at all three levels,
// in the real layout. Failed on build 1798130000: the wider-list stock had no visible price while the market was open.
const {chromium}=require('playwright');const fs=require('fs');let P=0,F=0;const ok=(c,m)=>{c?P++:(F++,console.log('FAIL',m))};
const TD=process.env.WOLF_TEST_DATA+'/trade/data/';
(async()=>{const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8').replace('window.__wt={','window.__ev=s=>eval(s);window.__wt={'),b=await chromium.launch();
const J=JSON.parse(fs.readFileSync(TD+'elc.json','utf8')),A=Date.parse(J.at),W=JSON.stringify({at:new Date(A-3*36e5).toISOString(),items:{GOOG:Object.assign({},J.items.NVDA,{sym:'GOOG'})}}),C=fs.readFileSync(TD+'c/NVDA.json','utf8');
const day=new Date(A).toISOString().slice(0,10),at=(d,h)=>Date.parse(day+'T00:00:00Z')+d*864e5+h*36e5;
const ST=[['open',A+8*6e4],['after the close',at(0,21.5)],['night',at(1,3)],['before the open',at(1,12)],['weekend',at(2,15)],['holiday 25 Dec',Date.parse('2026-12-25T16:00:00Z')]];
for(const [nm,T0] of ST)for(const lv of ['beg','pro']){
 const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',hasTouch:true}),p=await c.newPage();
 await p.addInitScript(()=>{try{Object.defineProperty(window,'mlAll',{get:()=>false,set(){},configurable:true})}catch(e){}});
 await p.clock.install({time:new Date(T0)});
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 await p.route(/raw\.githubusercontent\.com\/.*\/wide\/elc\.json/,r=>r.fulfill({body:W,contentType:'application/json'}));
 await p.route(/raw\.githubusercontent\.com\/.*\/wide\/c\//,r=>r.fulfill({body:C,contentType:'application/json'}));
 await p.addInitScript(l=>{localStorage.setItem('wt_lvl',l);localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1')},lv);
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'domcontentloaded'});await p.clock.runFor(3000);await p.waitForTimeout(600);
 for(const t of ['NVDA','GOOG','BTC']){await p.evaluate(t=>window.__ev("open('"+t+"')"),t);for(let i=0;i<5;i++){await p.clock.runFor(900);await p.waitForTimeout(250)}
  const r=await p.evaluate(()=>{const h=document.querySelector('#view h2'),e=h&&h.querySelector('[data-lp]');if(!e)return {no:1,tx:(document.getElementById('view').innerText||'').slice(0,80)};const bx=e.getBoundingClientRect(),d=e.closest('details');
   return {v:bx.height>0&&bx.width>0,shut:!!d&&!d.open,n:parseFloat(e.textContent.replace(/,/g,'')),in:h.innerText.replace(/\s+/g,' ').includes(e.textContent.trim()),h:(e.closest('h2>small')||h).innerText.replace(/\s+/g,' '),wold:!!h.querySelector('[data-wold]')}});
  ok(!r.no&&r.v&&!r.shut&&r.n>0&&r.in,nm+' · '+lv+' · '+t+': the price stands in sight at the top '+JSON.stringify(r));
  if(t==='BTC'){const g=await p.evaluate(()=>{const h=document.querySelector('#view h2');return {live:!!h.querySelector('.live'),cold:(h.querySelector('[data-cold]')||{}).textContent||'',tag:(h.querySelector('.fd')||{}).textContent||''}});
   ok(g.live||/last price .*\d\d:\d\d Oslo/.test(g.cold)||/^Live|^Delayed \d+ min/i.test(g.tag.trim()),nm+' · '+lv+' · BTC: the price is either live or carries its time '+JSON.stringify(g));
   if(/weekend|holiday/.test(nm))ok(!g.live&&/last price \w{3},? \d+ \w{3}, \d\d:\d\d Oslo/.test(g.cold),nm+' · '+lv+' · BTC with a stopped feed: no "live", the day and time of the price | '+g.cold)}
  if(t==='GOOG'&&nm==='open')ok(r.wold&&/updated hourly, not live/.test(r.h)&&!/\blive\b/.test(r.h.replace('not live','')),nm+' · '+lv+' · GOOG: the hourly price is named with its time, not called live | '+r.h)}
 await c.close()}
await b.close();console.log(`top price: ${P} passed, ${F} failed`);process.exit(F?1:0)})().catch(e=>{console.log(e.message);console.log('test crashed: 0 passed, 1 failed');process.exit(1)});
