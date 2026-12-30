// Market Pulse: calm first screen - weather verdict in one line (details on tap), pages by importance (Markets / Drivers / More / Top movers) with tabs and swipe, movers sliding slowly, updates by itself
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const errs=[];const BV=(H.match(/const BUILD='([^']*)'/)||[])[1];
// judge 23 Dec 2026: this test used the real clock, and two checks failed whenever the US market was closed (a tile takes its file's price only in
// regular hours, and the test's file says ses 'reg'). The page clock now starts on Wed 16 Dec 2026 17:00 UTC (US market open) and keeps running.
const OFF=Date.now()-Date.parse('2026-12-16T17:00:00Z');const at=s=>new Date(Date.now()-OFF-s*1000).toISOString().slice(0,19)+'Z';const sp=n=>Array.from({length:40},(_,i)=>100+Math.sin(i/4)*n+i/5);
const C=(t,n,px,ch)=>({t,n,px,ch,sp:sp(2)});
let MV={at:at(240),ses:'reg',wx:{k:'weak',ic:'🌧',t:'Weak and choppy',x:'The market is under its long-term trend and jumps often fade. WOLF Swing is paused until it recovers.',up:false,vix:23.4,notes:['🏦 Fed decision tomorrow. Tested 2005-2026: drift up.']},
 cards:[C('SPY','S&P 500',708.11,0.66),C('QQQ','Nasdaq 100',642.46,1.56),C('DIA','Dow 30',491.7,-0.4),C('IWM','Russell 2000',264.8,0.2),C('VIX','Fear index',23.45,-10.6),C('US10Y','10-year yield',4.883,-0.93),C('DXY','US dollar',105.76,0.08),C('OIL','Oil',78.36,1.58),C('GLD','Gold',337.9,-0.06),C('BTC','Bitcoin',47223.9,-2.59),C('ETH','Ethereum',1477.2,-0.89)],
 up:[{t:'UAL',px:113.5,ch:11.11},{t:'NVDA',px:140,ch:9.1},{t:'COHR',px:258,ch:8.01},{t:'LI',px:11.5,ch:8.45},{t:'SHOP',px:162,ch:10.9}],dn:[{t:'GME',px:20.9,ch:-17.16},{t:'DELL',px:302,ch:-8.34},{t:'CF',px:107,ch:-6.94},{t:'APA',px:40,ch:-8.18}]};
const mk=async(mv,o={},lvl)=>{const ctx=await b.newContext(Object.assign({viewport:{width:390,height:844},serviceWorkers:'block'},o));const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await p.route(/version\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({v:BV})}));
 await p.route(/data\/movers\.json/,r=>mv===null?r.fulfill({status:404,body:'no'}):r.fulfill({contentType:'application/json',body:JSON.stringify(typeof mv==='function'?mv():mv)}));
 await p.addInitScript(o=>{const D0=Date;class D extends D0{constructor(...a){if(a.length)super(...a);else super(D0.now()-o)}static now(){return D0.now()-o}};window.Date=D},OFF);await p.addInitScript(l=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');if(l)localStorage.setItem('wt_lvl',l)},lvl||'');
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2500);return p};
let cur=MV;let p=await mk(()=>cur);
ok(await p.$eval('#mk',e=>!e.hidden),'pulse shown');ok(await p.$eval('#tape',e=>e.hidden),'old tape hidden');
// weather: the verdict at one glance
let hx=await p.$eval('#wxh',e=>e.innerText);ok(/Weak and choppy/.test(hx)&&/buy less · take profits sooner/i.test(hx),'weather closed: name, verdict, note count');
ok(!/WOLF Swing is paused/.test(hx)&&!/Fed decision/.test(hx),'details hidden until tapped');
ok(await p.evaluate(()=>{const m=document.getElementById('mnStrip'),t=document.getElementById('mtc');return m&&t&&t.getBoundingClientRect().top<innerHeight/2&&t.getBoundingClientRect().bottom<=m.getBoundingClientRect().top+1}),'the answer of the day comes first and the market moons follow it (Moonlight, approved 23 Dec 2026): '+await p.evaluate(()=>Math.round(document.getElementById('mtc').getBoundingClientRect().top)+', moons '+Math.round(document.getElementById('mnStrip').getBoundingClientRect().top)+' of '+innerHeight));
await p.click('#wxh .nm');await p.waitForTimeout(200);hx=await p.$eval('#wxh',e=>e.innerText);
ok(/WOLF Swing is paused/.test(hx)&&/S&P 500 under its trend/.test(hx)&&/Fear index 23\.4/.test(hx)&&/Fed decision tomorrow/.test(hx),'tap opens: text, facts, note');
ok(/4 min ago/.test(await p.textContent('#mk .mtb')),'age of the data shown');
ok(await p.$eval('#wxh',e=>e.style.getPropertyValue('--wxc')==='#ffb020'),'weak = amber');
// tiles by level
const tl=()=>p.$$eval('#mk .pt',x=>x.map(e=>e.dataset.mk));const tabs=()=>p.$$eval('#mk [data-mkp]',x=>x.map(e=>e.textContent+(e.classList.contains('on')?'*':'')));
ok((await tabs()).join()==='Markets*,Top movers','simple: 2 pages '+(await tabs()));
ok((await tl()).join()==='SPY,QQQ,BTC,GLD','simple: 4 tiles '+(await tl()));
ok(await p.$eval('#mk .pt[data-mk="SPY"]',e=>/S&P 500/.test(e.innerText)&&/708\.11/.test(e.innerText)&&/▲ \+0\.66%/.test(e.innerText)&&e.classList.contains('u')),'S&P tile green');
ok(await p.$eval('#mk .pt[data-mk="BTC"]',e=>/\$47,224/.test(e.innerText)&&/▼ −2\.59%/.test(e.innerText)&&e.classList.contains('d')),'Bitcoin tile red, $');
ok(await p.$eval('#mk .pt[data-mk="SPY"] svg path[stroke]',e=>e.getAttribute('d').split('L').length===40),'small line with 40 points');
await p.evaluate(()=>[...document.querySelectorAll('[data-lvl]')].find(b=>b.dataset.lvl==='pro').click()).catch(()=>{});await p.waitForTimeout(1600);
let t2=await tl();if(t2.length===4){await p.evaluate(()=>{localStorage.setItem('wt_lvl','pro')});await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(2500);t2=await tl()}
ok(t2.join()==='SPY,QQQ,BTC,GLD,VIX,US10Y,DXY,OIL,DIA,IWM,ETH','pro: markets first, then the drivers '+t2);ok((await tabs()).join()==='Markets*,Drivers,More,Top movers','pro: 4 pages '+(await tabs()));
ok(await p.$eval('#wxh',e=>e.classList.contains('open')),'weather stays open after a redraw');
await p.click('#mk [data-mkp="1"]');await p.waitForTimeout(900);ok(await p.$eval('#pgr',r=>Math.round(r.scrollLeft/(r.clientWidth+12))===1)&&(await tabs())[1]==='Drivers*','tab opens the Drivers page');
await p.$eval('#pgr',r=>r.scrollTo({left:0}));await p.waitForTimeout(500);ok((await tabs())[0]==='Markets*','swiping back moves the tab');
ok(await p.$eval('#mk .pt[data-mk="VIX"]',e=>e.classList.contains('u')&&/▼ −10\.60%/.test(e.innerText)),'falling fear index is green');
ok(await p.$eval('#mk .pt[data-mk="US10Y"]',e=>/4\.88%/.test(e.innerText)),'10-year yield shown as %');
// movers
await p.click('#mk [data-mkp="3"]');await p.waitForTimeout(900);ok((await tabs())[3]==='Top movers*','movers page open');
const up=await p.evaluate(()=>[...document.querySelectorAll('#mk .mvr')[0].querySelectorAll('.mv')].map(e=>e.dataset.mk));ok(up.slice(0,5).join()==='UAL,NVDA,COHR,LI,SHOP','up row order kept');
ok(await p.$eval('#mk .mv[data-mk="GME"]',e=>/▼ −17\.16%/.test(e.innerText)&&e.classList.contains('d')),'GME red chip');
const s0=await p.$$eval('#mk [data-auto]',x=>x.map(r=>r.scrollLeft));await p.waitForTimeout(1500);const s1=await p.$$eval('#mk [data-auto]',x=>x.map(r=>r.scrollLeft));
ok(s0.length===2&&s0.every((v,i)=>s1[i]<v-5),'both mover rows slide left to right: '+s0.map(Math.round)+' -> '+s1.map(Math.round));ok(s0[0]-s1[0]<70,'slow: '+Math.round(s0[0]-s1[0])+'px in 1.5 s');
await p.$eval('#mk .mvr .mv',e=>e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})));const h0=await p.$eval('#mk .mvr',r=>r.scrollLeft);await p.waitForTimeout(3600);const h1=await p.$eval('#mk .mvr',r=>r.scrollLeft);await p.$eval('#mk .mvr .mv',e=>e.dispatchEvent(new PointerEvent('pointerup',{bubbles:true})));
ok(Math.abs(h1-h0)<2,'finger on the row: it stops, also longer than 3 s');await p.waitForTimeout(4200);ok(await p.$eval('#mk .mvr',r=>r.scrollLeft)<h1-5,'starts again after 3 s');
await p.$eval('#mk .mvr',r=>{r.scrollLeft=3;r._x=3;r._hold=0});await p.waitForTimeout(600);const el=await p.$eval('#mk .mvr',r=>[r.scrollLeft,r.scrollWidth,r.clientWidth]);ok(el[0]>el[1]/2-el[2],'endless loop '+el);
ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways page scroll');
// update without reload
cur=JSON.parse(JSON.stringify(MV));cur.at=at(5);cur.cards[0].px=710.5;cur.wx={k:'fear',ic:'⛈',t:'Fear',x:'Careful.',up:false,vix:33,notes:[]};cur.up.unshift({t:'MU',px:800,ch:14.2});
await p.waitForFunction(()=>/710\.5/.test((document.querySelector('#mk .pt[data-mk="SPY"]')||{}).innerText||''),null,{timeout:70000}).catch(()=>{});
ok(/710\.5/.test(await p.$eval('#mk .pt[data-mk="SPY"]',e=>e.innerText)),'new prices arrive by themselves');ok(!!(await p.$('#mk .mv[data-mk="MU"]')),'new mover arrives');
ok((await tabs())[3]==='Top movers*'&&await p.$eval('#pgr',r=>Math.round(r.scrollLeft/(r.clientWidth+12))===3),'the open page stays open after an update');
ok(await p.$eval('#wxh',e=>/Fear/.test(e.innerText)&&/careful/i.test(e.innerText)&&!!e.style.getPropertyValue('--wxc')),'weather changes to Fear (red)');await p.click('#mk [data-mkp="0"]');await p.waitForTimeout(800);
// tap, stock page
await p.$eval('#mk .pt[data-mk="QQQ"]',e=>e.click());await p.waitForTimeout(1500);ok(await p.evaluate(()=>location.hash==='#QQQ'),'tap Nasdaq opens QQQ');await p.waitForTimeout(1200);ok(await p.$eval('#mk',e=>e.hidden),'hidden on the stock page');
// pro: everything; no weather in the file: tiles still shown; fallback; reduced motion
p=await mk(MV,{},'pro');ok((await p.$$('#mk .pt')).length===11&&(await p.$$eval('#mk [data-mkp]',x=>x.map(e=>e.textContent))).join()==='Markets,Drivers,More,Top movers','pro: all 11 tiles on 4 pages');
const nw=JSON.parse(JSON.stringify(MV));nw.wx=null;p=await mk(nw);ok(!(await p.$('#wxh'))&&(await p.$$('#mk .pt')).length===4,'no weather data: tiles only, no crash');
p=await mk(null);ok(await p.$eval('#mk',e=>e.hidden)&&await p.$eval('#tape',e=>!e.hidden),'no movers file: old tape stays');
p=await mk(MV,{reducedMotion:'reduce'});const r0=await p.$eval('#mk .mvr',r=>r.scrollLeft);await p.waitForTimeout(1200);ok(await p.$eval('#mk .mvr',r=>r.scrollLeft)===r0,'reduced motion: no sliding');
ok(errs.length===0,'no page errors: '+errs.join(' | '));
console.log(`market pulse: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
