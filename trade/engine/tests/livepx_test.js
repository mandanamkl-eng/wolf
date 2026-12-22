const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const b=await chromium.launch();const cx=await b.newContext({viewport:{width:390,height:1200},serviceWorkers:'block'});const p=await cx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
const M4={open:{PRU:{kind:'stocks',sig_d:'2026-12-08',px:117.51,entry:117,entry_d:'2026-12-09',days:0,stop:99.88}},view:{PRU:{px:117.51}},closed:[],intense:{}};await wolfReady(p,{m4:M4,px:{PRU:118.5,NVDA:130}});   // 118.5 is inside the 3% guard against rough prices
await p.addInitScript(()=>{localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');localStorage.setItem('wt_lvl','beg');localStorage.setItem('wt_pos',JSON.stringify({'PRU|m4|2026-12-08':{px:117,amt:1000,ts:Date.parse('2026-12-09')}}))});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1500);
const t=await p.evaluate(()=>document.getElementById('view').innerText);
ok(t.includes('PRU')&&/\+\$12\.8/.test(t)&&t.includes('$1,013'),'PRU uses the live 5-min price 118.5: +$12.82 ($1,000 → $1,013): '+t.replace(/\n/g,' | ').slice(0,900));
await p.click('[data-pg="sig"]');await p.waitForTimeout(900);const s=await p.evaluate(()=>{document.querySelectorAll('#view details').forEach(d=>d.open=true);return document.getElementById('view').innerText});ok(/PRU[\s\S]{0,160}\+1\.3%/.test(s),'Signals page shows +1.3% for PRU: '+(s.match(/PRU[^\n]*\n[^\n]*/)||[''])[0]);
ok(errs.length===0,'errors '+errs.join(';'));console.log(`live price: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
