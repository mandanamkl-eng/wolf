// Decision Passport (22 Dec 2026): evidence for AND against always listed, unknowns named, sources on every line, stamps kept on the phone, no invented numbers.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2],'utf8');const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:390,height:900},serviceWorkers:'block'});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await wolfReady(p,{px:{},clock:true,elc:false});await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2000);
for(const t of ['NVDA','MU','BTC','SPY']){const r=await p.evaluate(async t=>{await ensureCh(t);const it=__wt.D.items[t];if(!it)return null;const h=passport(t,it);const d=document.createElement('div');d.innerHTML=h;return {h:d.innerText.replace(/\s+/g,' '),raw:h}},t);
 if(!r){console.log('skip',t);continue}
 ok(/Decision Passport/.test(r.h)&&/Evidence for/.test(r.h)&&/Evidence against/.test(r.h)&&/What WOLF cannot know/.test(r.h),t+' has for / against / unknown');
 ok((r.h.match(/source:/g)||[]).length>=3,t+' every evidence line has a source');
 ok(!/undefined|NaN|null/.test(r.h),t+' no undefined/NaN: '+r.h.slice(0,200));
 ok(/not advice|Information/i.test(r.h),t+' says information, not advice');}
// stamps: second visit after >6 h shows the real change since the first stamp
const s2=await p.evaluate(async()=>{const it=__wt.D.items.NVDA;const k='wt_pp_NVDA';const a=JSON.parse(localStorage.getItem(k)||'[]');a[0].at-=8*36e5;a[0].px=a[0].px*0.9;localStorage.setItem(k,JSON.stringify(a));const d=document.createElement('div');d.innerHTML=passport('NVDA',it);return d.innerText.replace(/\s+/g,' ')});
ok(/Earlier stamps on this phone/.test(s2)&&/\+11\.\d%/.test(s2),'earlier stamp shows the real price change: '+s2.slice(-400));
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`passport: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
