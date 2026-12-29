// Wolf Hour, Moon row, Sealed Passport (22 Dec 2026)
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2],'utf8');const b=await chromium.launch();const errs=[];
async function open(iso){const ctx=await b.newContext({viewport:{width:390,height:1800},serviceWorkers:'block'});await ctx.clock.install({time:Date.parse(iso)});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_tb_mm5','1');localStorage.setItem('wt_wtest','0');localStorage.setItem('wt_fav',JSON.stringify(['NVDA','MU','BTC']))});
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(3500);return [p,ctx]}
// Wolf Hour: 15:00Z on 17 Dec = 10:00 NY, open -> next is the close 16:00 NY = 22:00Z = 6 h
let [p,ctx]=await open('2026-12-17T15:00:00Z');
let t=await p.evaluate(()=>{const e=document.getElementById('whH');return e?e.innerText.replace(/\s+/g,' '):null});
ok(t&&/WOLF HOUR/.test(t)&&/US market close/.test(t)&&/06:00/.test(t),'wolf hour: close in 06:00 -> '+t);
ok(/\d\d:\d\d Oslo/.test(t||''),'wolf hour shows Oslo time');
await p.evaluate(()=>{localStorage.setItem('wt_brief','1');go('news')});await p.waitForTimeout(2000);
let m=await p.evaluate(()=>{const e=document.getElementById('dayHub');return e?e.innerText.replace(/\s+/g,' '):''});
await p.evaluate(()=>go('trade'));await p.waitForTimeout(1200);

ok(!/σ/.test(m),'no sigma outside Pro');
const n=await p.evaluate(()=>document.querySelectorAll('#mnStrip [data-ft]').length);ok(n>=1,'moon row has symbols: '+n);
ok(!/undefined|NaN/.test(m),'no undefined/NaN');
// Pro shows sigma
await p.evaluate(()=>{setLvl('pro')});await p.waitForTimeout(800);
m=await p.evaluate(()=>{const d=document.createElement('div');d.innerHTML=mnStrip();return d.textContent});ok(/σ/.test(m),'Pro moon row shows sigma');
// Sealed passport
const r=await p.evaluate(async()=>{await ensureCh('NVDA');const it=__wt.D.items.NVDA;localStorage.removeItem('wt_pp_NVDA');const h=passport('NVDA',it);const d=document.createElement('div');d.id='tp';d.innerHTML=h;document.body.appendChild(d);await new Promise(r=>setTimeout(r,600));
 const a=JSON.parse(localStorage.getItem('wt_pp_NVDA')||'[]'),s=a[a.length-1];const d2=document.getElementById('tp');d2.innerHTML=passport('NVDA',it);await new Promise(r=>setTimeout(r,700));
 const v1=d2.querySelector('[data-ppv]')?.innerText;
 a[a.length-1].p.v='BUY (edited)';localStorage.setItem('wt_pp_NVDA',JSON.stringify(a));d2.innerHTML=passport('NVDA',it);await new Promise(r=>setTimeout(r,700));
 return {sealed:!!(s&&s.h&&/^[0-9a-f]{64}$/.test(s.h)),hasP:!!(s&&s.p),v1,v2:d2.querySelector('[data-ppv]')?.innerText,txt:d2.innerText}});
ok(r.sealed&&r.hasP,'stamp sealed with sha-256');
ok(/unchanged/.test(r.v1||''),'untouched record verifies: '+r.v1);
ok(/does not match/.test(r.v2||''),'edited record is flagged: '+r.v2);
ok(/neither independently signed nor proof/.test(r.txt),'seal says it is not an external timestamp');
await ctx.close();
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`ideas: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
