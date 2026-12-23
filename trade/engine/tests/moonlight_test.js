// Moonlight layout (23 Dec 2026): one main message and one gold button per screen, everything else one tap away and nothing lost, no jump, no sideways scroll.
// node -r ./_offline.js moonlight_test.js
process.env.WOLF_ML='1';
const {chromium}=require('playwright');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const b=await chromium.launch(),T0=Date.parse(wolfData('trade/data/elc.json').at)+18e4;
await Promise.all([[390,844,'pro','dark'],[390,844,'beg','light'],[320,568,'adv','dark']].map(async([w,h,lv,look])=>{const n=lv+' '+w,errs=[],p=await(await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errs.push(e.message));
 await wolfReady(p,{px:{},clock:true,elc:false,T0});await p.addInitScript(([l,k])=>{for(const [a,v] of Object.entries({wt_gd:'0',wt_inst:'1',wt_lvl:l,wt_look:k,wt_fav:'["NVDA"]'}))localStorage.setItem(a,v)},[lv,look]);
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1000);
 const gold=()=>p.evaluate(()=>[...document.querySelectorAll('.mlCta')].filter(e=>!e.closest('[data-mz-off]')&&e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return {t:e.textContent,b:r.bottom,h:r.height}})),wide=async m=>ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),n+' '+m+': no sideways scroll');
 const nav=await p.evaluate(()=>document.getElementById('nav').getBoundingClientRect().top);let g=await gold();ok(g.length===1&&g[0].b<=nav&&g[0].h>=44,n+': Home has one gold button, on the first screen '+JSON.stringify(g)+' nav '+nav);
 ok(await p.locator('#mnStrip svg.mlMoon').filter({visible:true}).count()>=(lv==='beg'?3:6)&&await p.evaluate(l=>document.querySelectorAll('#mnStrip .mmG .mm').length===(l==='beg'?3:6),lv),n+': three moons in Simple, six otherwise');ok(!await p.locator('#mnStrip .mnA').count(),n+': no rings');
 ok(await p.evaluate(()=>{const l=document.querySelector('.lvlrow'),m=document.getElementById('mtc');return l.getBoundingClientRect().bottom<=m.getBoundingClientRect().top}),n+': Simple / Advanced / Pro and Guide stay above everything');
 await wide('Home');
 // every card of Home is in a section or always on screen, and each section shows its own
 const tabs=await p.$$eval('#mlTabs [data-mt]',e=>e.map(x=>x.dataset.mt));ok(tabs.length===(lv==='beg'?2:4),n+': sections '+tabs);const ids=()=>p.evaluate(()=>[...document.querySelectorAll('.wrap>*,#view>*')].filter(e=>!e.closest('[data-mz-off]')&&e.getBoundingClientRect().height>0&&e.id).map(e=>e.id));
 const all=await p.evaluate(()=>[...document.querySelectorAll('[data-mz-off]')].filter(e=>e.scrollHeight>0&&e.id).map(e=>e.id)),seen=new Set();for(const t of tabs){await p.click(`#mlTabs [data-mt=${t}]`);await p.waitForTimeout(350);(await ids()).forEach(i=>seen.add(i));await wide(t)}ok(all.every(i=>seen.has(i)),n+': every hidden card opens in a section, missing: '+all.filter(i=>!seen.has(i)));
 await p.click('#mlTabs [data-mt=today]');await p.waitForTimeout(200);
 // the gold button opens the list; a waiting idea is short, one tap shows the rest, the risk stays in sight
 await p.click('#mth');await p.waitForTimeout(400);const c=await p.$('#mtb .bc.mlWait');if(c){ok(await c.$eval('.rsk',e=>e.getClientRects().length>0),n+': the money at risk is in sight');const h0=(await c.boundingBox()).height;await (await c.$('.mlDt')).click();ok((await c.boundingBox()).height>h0+60,n+': one tap opens why and size')}
 ok(await p.evaluate(()=>{const c=document.querySelector('#mtb .bc[data-card]');if(!c)return true;const l=c.querySelectorAll('.limL');l.forEach(x=>x.classList.remove('limL'));document.querySelector('.wrap').appendChild(document.createElement('i')).remove();return new Promise(r=>queueMicrotask(()=>queueMicrotask(()=>r(!c.classList.contains('mlSh')&&!c.querySelector('.mlDt')))))}),n+': an idea without a block is never shortened');
 // search: one icon where the app has a search field
 const s=p.locator('#mlFind');if(await s.isVisible()){await s.click();ok(await p.evaluate(()=>document.activeElement.id)==='q',n+': the search icon opens the field');await p.fill('#q','NVDA');await p.press('#q','Enter')}else{await p.click('#nav [data-pg=watch]');await p.click('#view .row[data-t=NVDA]')}await p.waitForTimeout(1200);
 g=await gold();ok(g.length<=1,n+': a stock has at most one gold button '+JSON.stringify(g));if(g.length){await p.click('.actcard .mlCta');await p.waitForTimeout(400);ok(await p.getAttribute('#mlTabs [data-mt=turns]','aria-pressed')==='true',n+': it opens Growth & Decline')}
 for(const t of ['turns','chart','news','answer']){await p.click(`#mlTabs [data-mt=${t}]`);await p.waitForTimeout(400);await wide('stock '+t);
  if(t==='turns'){const m=await p.evaluate(()=>[...document.querySelectorAll('.phR')].map(r=>({g:/Growth/.test(r.innerText),x:parseFloat(r.querySelector('.mlW .moon').style.left)})));ok(m.every(q=>q.g?q.x<50:q.x>50),n+': growth starts at the dark moon on the left, decline at the full moon on the right');
   const L=p.locator('#view [data-ph="1d"]').last();if(await L.count()){await L.evaluate(e=>e.scrollIntoView({block:'center'}));await p.waitForTimeout(200);const y=(await L.boundingBox()).y;await L.click();await p.waitForTimeout(700);ok(Math.abs((await L.boundingBox()).y-y)<=2,n+': the page does not jump on a tap')}}}
 for(const pg of ['sig','news','company','watch']){await p.click(`#nav [data-pg=${pg}]`);await p.waitForTimeout(600);await wide(pg);ok(await p.evaluate(()=>!document.querySelector('[data-mz-off]')&&!document.getElementById('mlTabs')),n+' '+pg+': nothing left hidden')}
 ok(!errs.length,n+': no script error '+errs)}));
await b.close();console.log(`moonlight: ${P} passed, ${F} failed`);process.exit(F?1:0)})();
