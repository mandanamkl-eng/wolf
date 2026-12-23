// A tap on Next 4 hours / Today / 10 trading days, on a timeframe or on the zoom keeps the pressed button under the finger (owner 23 Dec 2026: "the page jumps down and I have to scroll back up").
// node -r ./_offline.js keep_place_test.js ../../index.html
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8'),b=await chromium.launch(),T0=Date.parse(wolfData('trade/data/elc.json').at)+18e4;
await Promise.all(['simple','adv','pro'].map(async l=>{const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',hasTouch:true}),p=await c.newPage();p.on('pageerror',e=>ok(false,l+' '+e.message));await wolfReady(p,{px:{},clock:true,elc:false,T0});
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await p.addInitScript(l=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1');localStorage.setItem('wt_lvl',l)},l);
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/#NVDA',{waitUntil:'networkidle'});await p.waitForTimeout(1200);await p.evaluate(l=>setLvl(l),l);await p.waitForTimeout(900);
await p.addStyleTag({content:'*{overflow-anchor:none!important}'});   // iPhone Safari has no scroll anchoring of its own
for(const s of ['[data-lvm="4h"]','[data-lvm="day"]','[data-lvm="10"]','[data-ph="15m"]','[data-ph="1d"]','[data-ph="1h"]','[data-c="1h"]','[data-zm="1"]']){const q=await p.$('#view '+s);if(!q){ok(false,l+' '+s+' missing');continue}
 await q.evaluate(e=>{for(let d=e.parentElement;d;d=d.parentElement)if(d.tagName==='DETAILS')d.open=true;e.scrollIntoView({block:'center'})});await p.waitForTimeout(150);
 // the place of the button right after every painted frame for 0.7 s after the tap
 const r=await p.evaluate(s=>new Promise(done=>{const g=()=>{const e=document.querySelector('#view '+s);return e?e.getBoundingClientRect().top:NaN},a=g(),o=[],t0=performance.now();document.querySelector('#view '+s).click();const mc=new MessageChannel();mc.port1.onmessage=()=>{o.push(Math.abs(g()-a));performance.now()-t0<700||o.length<5?requestAnimationFrame(f):done(o)};const f=()=>mc.port2.postMessage(0);requestAnimationFrame(f)}),s);
 ok(r.length>3&&r.at(-1)<=2&&r.filter(v=>v>3).length<=1&&r.every(v=>v<=24),   // one frame of one text line at most, and back at once
  `${l} ${s}: the button moved ${Math.max(...r).toFixed(0)} px`)}
 // the person scrolls right after the tap: the page must follow the person
 const y=await p.evaluate(()=>new Promise(d=>{document.querySelector('#view [data-lvm="day"]').click();setTimeout(()=>{dispatchEvent(new WheelEvent('wheel'));const y=scrollY;scrollBy(0,-300);setTimeout(()=>d(y-scrollY),300)},200)}));ok(Math.abs(y-300)<5,l+' own scrolling is not pulled back: '+y)}));
await b.close();console.log(`keep place: ${P} passed, ${F} failed`);process.exit(F?1:0)})()
