// owner 18 Dec 2026: extra or repeated text hides behind a tap. One ⓘ per card at its title; no loose ⓘ rows; no "How to read" lines.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await ctx.clock.install({time:Date.parse('2026-12-17T15:00:00Z')});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{localStorage.setItem('wt_inst','1');localStorage.setItem('wt_lvl','beg')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'}).catch(()=>{});await p.waitForTimeout(2500);
ok(!(await p.evaluate(()=>/any stock or coin/.test(document.body.innerText))),'WOLF chart button has no extra subtitle');
ok(await p.evaluate(()=>{const s=document.getElementById('stl');return !s||!/US market open/.test(s.textContent)}),'status line does not repeat "US market open" from the top bar');
// 25 Dec 2026: a drawn frame never shows an open help line, also while the page is still being redrawn (they stayed open for about a second after each redraw)
await p.evaluate(()=>{window.__open=0;window.__fr=0;const f=()=>{window.__fr++;const n=[...document.querySelectorAll('#view details.mut:not(.nfoH)>summary')].filter(s=>/^How to read this chart$/.test(s.textContent)&&s.checkVisibility()).length;if(n>window.__open)window.__open=n;requestAnimationFrame(f)};requestAnimationFrame(f)});
await p.evaluate(()=>{document.getElementById('q').value='NVDA';document.getElementById('f').requestSubmit()});await p.waitForTimeout(3000);
await p.waitForTimeout(2500);{const r=await p.evaluate(()=>[window.__open,window.__fr]);ok(r[0]===0&&r[1]>50,'no drawn frame shows an open "How to read this chart" line during the redraws | most open at once '+r[0]+' in '+r[1]+' frames')}
const loose=await p.evaluate(()=>[...document.querySelectorAll('#view .sum details.nfo:not(.nfoI):not(.nfoF):not(.nfoH)')].filter(d=>d.checkVisibility()).map(d=>d.textContent.trim().slice(0,40)));
ok(!loose.length,'no loose ⓘ rows inside cards: '+JSON.stringify(loose));
ok(await p.evaluate(()=>![...document.querySelectorAll('#view summary')].some(s=>s.checkVisibility()&&/How to read this chart/.test(s.textContent))),'no visible "How to read this chart" lines');
const cards=await p.evaluate(()=>[...document.querySelectorAll('#view .sum,#view .pcw')].filter(c=>c.checkVisibility()).map(c=>[...c.querySelectorAll('.nfoT')].filter(b=>b.closest('.pcw,.sum,.actcard,details.tfg')===c).length));
ok(cards.every(n=>n<=1),'at most one ⓘ per card '+cards);
const lv=await p.$('.sum:has(.lvr) .nfoT');ok(!!lv,'Levels card has an ⓘ');
if(lv){const vis=()=>p.evaluate(()=>{const c=document.querySelector('.sum:has(.lvr)');return [...c.querySelectorAll('.nfoH')].some(d=>d.checkVisibility())});
  ok(!(await vis()),'Levels notes hidden at first');await lv.click();await p.waitForTimeout(200);ok(await vis(),'one tap on ⓘ opens the notes');
  await (await p.$('.sum:has(.lvr) .nfoT')).click();await p.waitForTimeout(200);ok(!(await vis()),'second tap closes them')}
ok(await p.evaluate(()=>{const w=document.getElementById('symWhere');return w&&!/live \d/.test(w.querySelector('b')?.parentElement?.textContent.slice(0,60)||'')&&!!w.querySelector('details.whM')}),'Where card: no repeated price; ranges + averages behind a tap');
await p.evaluate(()=>{const d=document.querySelector('#symWhere details.whM');d.open=true});await p.waitForTimeout(300);
await p.evaluate(()=>{window.PXL=window.PXL||{};PXL.NVDA=(PXL.NVDA||137.95)+0.37;whereTick()});await p.waitForTimeout(200);
ok(await p.evaluate(()=>document.querySelector('#symWhere details.whM').open),'Ranges stay open when the live price updates');
ok(!(await p.evaluate(()=>/(\d\d:\d\d)–\1/.test(document.body.innerText))),'no "22:00–22:00" phase windows');
ok(!(await p.evaluate(()=>/NVDA \d+[mhdw] Line turning/.test(document.body.innerText))),'signal history does not repeat symbol + timeframe');
ok(!errs.length,'no page errors '+errs.join(' | '));
console.log(`lesstext: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
