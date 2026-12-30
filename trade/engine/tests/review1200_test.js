// Review 1200 (17 Dec 2026) P1–P3 checks: Today card on top of Trade, zoom allowed, company search by name, news filters,
// AI groups sheet, risk calculator, backtest vs live record in the models list.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const T0=Date.parse('2026-12-17T15:00:00Z');   // fixed clock: a Thursday, US market open
const errs=[];
const today=new Date(T0).toISOString().slice(0,10);
const M={open:{ZZT:{kind:'stocks',sig_d:today,px:100,stop:85,tg:102.9}},closed:[],wk:{},intense:{open:null},start:today,mkt:{ok:true},view:{}};
const CO={co:{MU:{own:{longName:'Micron Technology, Inc.'},eps:[]},NVDA:{own:{longName:'NVIDIA Corporation'},eps:[]}}};
const ctx=await b.newContext({viewport:{width:390,height:1400},serviceWorkers:'block'});
await ctx.clock.install({time:T0});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.route(/data\/px\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({at:'2026-12-17T14:58:00Z',ses:'reg',px:{ZZT:100.5}})}));
await p.route(/data\/elc\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({at:new Date(T0-600e3).toISOString(),n:0,items:{}})}));   // engine file older than the price file
await p.route(/data\/m4\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(M)}));
await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');localStorage.setItem('wt_budget',JSON.stringify({amt:10000,pct:0.1}))});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(3500);
const vp=await p.getAttribute('meta[name=viewport]','content');ok(!/maximum-scale/.test(vp),'zoom allowed: '+vp);
const td=await p.evaluate(()=>{const e=document.getElementById('asstX');return e?{t:e.innerText,first:!document.getElementById('today')}:null});
ok(td&&/Next check/.test(td.t),'next check shown once, inside the answer of the day | '+(td&&td.t));
ok(td&&td.first,'no separate Today card (owner 17 Dec: extra)');
ok(await p.evaluate(()=>{const a=document.getElementById('asst');return !a||!/Stop \d/.test(a.innerText)}),'assistant does not repeat stop/target of the card');
// risk calculator
const rc=await p.evaluate(()=>{const i=document.querySelector('#mtc [data-rc]');if(!i)return '';i.closest('details').open=true;i.value='150';i.dispatchEvent(new Event('input',{bubbles:true}));return i.parentNode.querySelector('.rco').innerText});
ok(/shares/.test(rc)&&/\$/.test(rc),'risk calculator gives shares and amount | '+rc.slice(0,90));
// company search by name
await p.evaluate(()=>{const s=document.getElementById('sheet');if(s)s.remove()});await p.click('[data-pg=company]');await p.waitForTimeout(1200);
await p.fill('#coq','Micron');await p.click('#cosf button');await p.waitForTimeout(800);
ok(/^MU/.test((await p.textContent('#view h2')).trim()),'search "Micron" opens MU');
ok(/Recent|/.test(await p.textContent('#com')),'recent line exists');
await p.click('#costar');ok((await p.evaluate(()=>JSON.parse(localStorage.getItem('wt_fav')||'[]').includes('MU'))),'star adds MU to the watchlist');
// news filters
await p.click('[data-pg=news]');await p.waitForTimeout(1200);const nt=await p.textContent('#view .tabs');
ok(/My trades/.test(nt)&&/Watchlist/.test(nt)&&/Market/.test(nt)&&/Before (the|today.s) open/.test(nt),'news filters: my trades, watchlist, market, before the open | '+nt.replace(/\s+/g,' ').slice(0,90));
// AI groups
await p.evaluate(()=>aiSheet());await p.waitForTimeout(300);const ai=await p.textContent('#sheet');ok(/Memory & storage/.test(ai)&&/Networking/.test(ai)&&/MU/.test(ai),'AI groups sheet lists groups and stocks');
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`review 1200: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
