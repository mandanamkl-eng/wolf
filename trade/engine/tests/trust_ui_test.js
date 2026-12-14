// Acceptance tests for the trust layer in the real page (browser, fixed clock, local data, no network, no pushes, no broker calls).
//   node -r ./_offline.js trust_ui_test.js ../../index.html [screenshot dir]
// Fixtures are labelled test data built from the repo snapshot of 14 Dec 2026 (EVRG / SBUX / PRU / CRBG / QQQ); they are not current signals.
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const IDX=process.argv[2],SHOT=process.argv[3]||null;const H=fs.readFileSync(IDX,'utf8');const DATA=path.join(__dirname,'../../data');
const J=f=>JSON.parse(fs.readFileSync(path.join(DATA,f),'utf8'));
let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const URL0='https://mandanamkl-eng.github.io/wolf/trade/';
const M4=J('m4.json'),PX=J('px.json');
(async()=>{const b=await chromium.launch();const errs=[];
const open=async(o)=>{o=o||{};const p=await b.newPage({viewport:o.vp||{width:390,height:844},serviceWorkers:'block'});p.on('pageerror',e=>errs.push((o.name||'')+': '+e.message));
  await p.clock.setFixedTime(new Date(o.now||'2026-12-14T21:42:00Z'));
  await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
  if(o.m4)await p.route(/data\/m4\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(o.m4)}));
  if(o.px!==undefined)await p.route(/data\/px\.json/,r=>o.px===null?r.fulfill({status:503,body:''}):r.fulfill({contentType:'application/json',body:JSON.stringify(o.px)}));
  if(o.elcFail)await p.route(/data\/(elc|live)\.json/,r=>r.fulfill({status:503,body:''}));
  await p.addInitScript(ls=>{localStorage.setItem('wt_gd','0');for(const[k,v]of Object.entries(ls||{}))localStorage.setItem(k,v)},o.ls||{});
  await p.goto(URL0+(o.q||''),{waitUntil:'networkidle'});await p.waitForTimeout(o.wait||1800);return p};
const txt=p=>p.evaluate(()=>document.body.innerText);
const shot=async(p,n)=>{if(SHOT){fs.mkdirSync(SHOT,{recursive:true});await p.screenshot({path:path.join(SHOT,n+'.png')})}};
const firstScreen=async(p,vp)=>p.evaluate(h=>{const t=document.getElementById('today');if(!t)return {ok:false,why:'no today'};const st=t.querySelector('.tdm').getBoundingClientRect(),hd=t.querySelector('h2').getBoundingClientRect();
  const btn=t.querySelector(':scope > .tda .pri')||t.querySelector(':scope > .tda button');const r=btn.getBoundingClientRect(),nav=document.getElementById('nav').getBoundingClientRect();
  const at=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {ok:st.top>=0&&hd.bottom<=h&&r.bottom<=nav.top&&r.top>=0&&(at===btn||btn.contains(at)),btm:r.bottom,nav:nav.top,hit:at&&at.className}},vp.height);

// 01 / 02: fresh visit after US hours, three sizes: status + primary action without scrolling, nothing covers it, waiting state
for(const vp of [{width:360,height:740},{width:390,height:844},{width:1280,height:713}]){const p=await open({vp,name:'fresh'+vp.width});
  const fs1=await firstScreen(p,vp);ok(fs1.ok,`first screen ${vp.width}x${vp.height}: status and primary action visible, not covered ${JSON.stringify(fs1)}`);
  ok(!(await p.$('.inst')),`no install banner on the first visit ${vp.width}`);
  const t=await txt(p);ok(/Wait for the open\./.test(t)&&/Evergy/.test(t)&&/opens Tue 15:30 Oslo/.test(t),'after hours: next-open setup shows a waiting state with local open time');
  ok(!/Today: buy|BUY EVRG/.test(t),'no immediate buy wording for a next-open setup');ok(/No order or stop has been placed by WOLF\./.test(t),'explicit execution status');
  ok(!/How much money do you want to use/.test(t),'no capital question before a worked example');
  await shot(p,`01-waiting-${vp.width}x${vp.height}`);await p.close()}
// 03: no universal protection claim anywhere in the page source
ok(!/Every BUY comes with a safety stop|Every trade has a safety stop|safety stop on every/i.test(H),'no universal stop claim in the page');
ok(!/Max 2 new stock trades a day/.test(H)&&/at most 1 new stock idea a day and 3 a week/.test(H),'WOLF Swing caps match the engine (1/day, 3/week)');
ok(!/Ding/.test(H)&&!/You do not need to know anything/.test(H),'no "Ding" / "you do not need to know anything" copy');
ok(!/Connect your trading account/.test(H),'broker picker is a shortcut, not an account connection');

// worked example: 1,000 NOK exactly once, scenario values to 0.01
{const p=await open({name:'example'});await p.click('.tdex summary');const t=await txt(p);
  ok(/1,000 NOK in this example, reduction already included/.test(t),'example amount shown once, reduction included');ok(/-150\.23 NOK/.test(t)&&/-15\.02%/.test(t)&&/-0\.75%/.test(t),'stop-level scenario -150.23 NOK');
  ok(/\+37\.90 NOK/.test(t)&&/-60\.10 NOK/.test(t),'reference scenario +37.90, after example fees -60.10');ok(/Budget below one whole share/.test(t),'whole-share check');
  await shot(p,'02-worked-example-390x844');await p.click('#tdMy');ok(/How much money do you want to use/.test(await txt(p)),'capital question only when chosen');await p.close()}

// eligible example during the session with fresh prices
{const now='2026-12-15T15:00:00Z';const p=await open({now,px:{...PX,at:'2026-12-15T14:59:00Z',ses:'reg'},name:'valid'});const t=await txt(p);
  ok(/Idea to review: Evergy/.test(t)&&/Valid until Tue 22:00 Oslo/.test(t),'valid idea during the next session, with its deadline');ok(/Suggested stop level 69\.11\. Not placed by WOLF\./.test(t),'stop at tick precision, not placed');
  await shot(p,'03-eligible-390x844');await p.close()}
// expired: two days later the same idea is not an action
{const p=await open({now:'2026-12-16T22:30:00Z',px:{...PX,at:'2026-12-16T21:00:00Z'},name:'expired'});const t=await txt(p);
  ok(!/Wait for the open|Idea to review: Evergy/.test(t),'expired idea is not offered');ok(/expired; they stay in the record/.test(t),'expired ideas are counted, not hidden');
  await shot(p,'04-expired-390x844');await p.close()}

// 05 / 08: stale feed during the session: exits for recorded positions stay visible, fresh ideas suppressed, last verified quote named
{const m4={...M4,open:{EVRG:M4.open.EVRG},closed:[...M4.closed,{t:'PRU',kind:'stocks',sig_d:'2026-12-08',entry_d:'2026-12-09',entry:117.06,exit_d:'2026-12-15',exit:106.3,r:-9.4,why:'signal'},{t:'CRBG',kind:'stocks',sig_d:'2026-12-08',entry_d:'2026-12-09',entry:34.1,exit_d:'2026-12-15',exit:30.2,r:-11.6,why:'signal'}]};
  const pos=JSON.stringify({'PRU|m4|2026-12-08':{px:117.06,amt:1000,ts:1},'CRBG|m4|2026-12-08':{px:34.1,amt:1000,ts:1}});
  const p=await open({now:'2026-12-15T16:30:00Z',m4,px:{...PX,at:'2026-12-15T14:31:00Z'},ls:{wt_pos:pos},name:'stale'});const t=await txt(p);
  ok(/2 positions need review\./.test(t),'two exits -> count in the headline');ok((await p.$$('#today .tdr')).length===2,'both exits immediately reachable');
  ok(/Price data is stale\. Last verified quote at Tue 15:31 Oslo/.test(t),'stale data names the last verified quote');ok(!/Idea to review|No new setups|IDEA EVRG/.test(t),'no fresh idea and no "no opportunities" during a feed problem');
  await shot(p,'05-open-exits-stale-data-390x844');await p.close()}
{const p=await open({elcFail:true,px:null,name:'down'});const t=await txt(p);
  ok(/Price data is unavailable|Data status unknown/.test(t)&&!/No new setups/.test(t),'feed failure never says "no setups"');ok(!/WAIT EVRG|IDEA EVRG|Wait for the open/.test(t),'feed failure suppresses fresh actionable prompts');await shot(p,'06-data-failure-390x844');await p.close()}
// 08: a skipped setup gives no sell instruction; dismiss has undo
{const p=await open({name:'skip'});await p.click('#mth');await p.waitForTimeout(200);const d=await p.$('[data-skip]');ok(!!d&&/Dismiss idea/.test(await d.getAttribute('aria-label')),'accessible "Dismiss idea"');
  await d.click();await p.waitForTimeout(300);ok(/Idea dismissed/.test(await txt(p)),'undo offered');ok(!/SELL|Sell .* now/.test(await p.textContent('#today')),'skipped idea: no sell instruction');
  await p.click('#undoT button');await p.waitForTimeout(300);ok(/Wait for the open/.test(await p.textContent('#today')),'undo restores the idea');await p.close()}

// 07: stop states: no-stop rule (INTENSE BUY) and suggested stop (WOLF Swing) worded differently in "Did you buy?"
{const m4={...M4,intense:{open:{sig_d:'2026-12-14',px:600}}};const p=await open({m4,q:'?buy='+encodeURIComponent('QQQ|m4x|2026-12-14'),name:'nostop'});await p.waitForTimeout(800);
  const t=await p.textContent('#sheet');ok(/This rule does not use a stop-loss\./.test(t),'no-stop rule says so');ok(/No order or stop has been placed by WOLF/.test(t),'order status in the buy question');
  await shot(p,'07-no-stop-390x844');await p.close()}
{const p=await open({q:'?buy='+encodeURIComponent('EVRG|m4|2026-12-14'),ls:{wt_budget:JSON.stringify({amt:20000,pct:0.1}),wt_cur:'NOK'},name:'sized'});await p.waitForTimeout(800);
  const t=await p.textContent('#sheet');ok(/Suggested stop level 69\.11\. Not placed by WOLF\./.test(t),'suggested stop is a separate fact');
  ok(await p.inputValue('#mtA')==='1000','20,000 x 10% x 0.5 = 1,000 NOK, applied once');ok(/Loss if filled at the stop level/.test(t),'loss wording, not a loss cap');
  // 12: two taps cannot log two purchases
  await p.click('#mtY',{clickCount:2}).catch(()=>{});await p.waitForTimeout(300);const pos=JSON.parse(await p.evaluate(()=>localStorage.getItem('wt_pos')));ok(Object.keys(pos).length===1,'one purchase logged after a double tap');await p.close()}
// 10: legacy "kr" is not assumed to be NOK
{const p=await open({ls:{wt_budget:JSON.stringify({amt:20000,pct:0.1}),wt_cur:'kr'},name:'kr'});const t=await txt(p);ok(/NOK, SEK or DKK\?/.test(t),'bare kr asks which currency');await p.close()}

// 09 / 12: dialogs: close at the top inside the viewport, Escape closes, focus returns; broker sheet is a shortcut; order sending gated
{const p=await open({vp:{width:1280,height:713},name:'dialog'});await p.click('#mth');await p.waitForTimeout(200);await p.focus('#etO');await p.click('#etO');await p.waitForTimeout(300);
  const has=await p.$('#sheet');if(has){const r=await p.evaluate(()=>{const c=document.querySelector('#sheet .sheet-close').getBoundingClientRect();return {top:c.top,bottom:c.bottom,h:innerHeight}});
    ok(r.top>=0&&r.bottom<=r.h,'close control visible at the top at 1280x713');const st=await p.textContent('#sheet');ok(/Choose a broker shortcut/.test(st),'broker sheet title');ok(/turned off in this version/.test(st),'order sending gated in the picker');
    ok(/Copy symbol and open Nordnet/.test(st),'Nordnet capability described as copy + open');await shot(p,'10-broker-shortcut-1280x713');
    await p.keyboard.press('Escape');await p.waitForTimeout(200);ok(!(await p.$('#sheet')),'Escape closes the dialog without choosing a broker');ok(await p.evaluate(()=>document.activeElement&&document.activeElement.id==='etO'),'focus returns to the trigger')}
  else ok(false,'broker sheet did not open');await p.close()}
{const p=await open({ls:{wt_etoro:JSON.stringify({api:'x',usr:'y',env:'demo'}),wt_todo:'1'},name:'etoro'});ok(/eToro keys are stored on this phone\. Sending real orders is turned off/.test(await txt(p)),'stored eToro keys: order sending stays off');await p.close()}
{const p=await open({name:'esc'});await p.click('#today [data-ev]');await p.waitForTimeout(600);ok(!!(await p.$('#sheet[role=dialog]')),'evidence opens as a dialog');
  const t=await p.textContent('#sheet');ok(/historical-simulation/.test(t)&&/v5/.test(t)&&/3,141 \(docstring\) or 3,296/.test(t),'evidence shows versions and the conflicting counts');
  ok(/This rule does not use a stop-loss\./.test(t),'WOLF 90 / INTENSE stop policy in evidence');ok(/−?-38\.28%|-38\.28%/.test(t),'worst replay loss (INTC -38.28%) is visible');
  ok(/one per economic trade/.test(t),'economic trades counted once');await shot(p,'08-evidence-losses-390x844');
  await p.keyboard.press('Escape');await p.waitForTimeout(200);ok(!(await p.$('#sheet')),'Escape closes evidence');
  ok(await p.evaluate(()=>document.activeElement&&document.activeElement.dataset&&document.activeElement.dataset.ev==='1'),'focus returns to the Evidence button');await p.close()}
// 05: Pro list: one row per trigger, rule variants named
{const p=await open({ls:{wt_lvl:'pro',wt_mode:'pro'},name:'pro'});const t=await p.evaluate(()=>[...document.querySelectorAll('.row.sg')].map(x=>x.innerText.replace(/\n/g,' ')).join('\n'));const n=(t.match(/^SBUX /gm)||[]).length;
  ok(/^SBUX .*Swing 4h ⭐⭐ \+ .*Swing 4h ⭐⭐⭐ · same trigger/m.test(t),'two variants on the same bar are labelled, not shown as identical cards');ok(n<=1,'SBUX listed once in the signal list ('+n+')');await p.close()}
// ledger row with a loss on the Signals page
{const p=await open({name:'record'});await p.click('[data-pg=sig]');await p.waitForTimeout(800);await p.click('text=All closed trades');await p.waitForTimeout(200);
  ok(/-38\.28%|−38\.28%/.test(await txt(p)),'losing rows stay in the record');await p.evaluate(()=>{const d=[...document.querySelectorAll('details')].find(x=>/All closed trades/.test(x.textContent));if(d)d.scrollIntoView()});await shot(p,'09-losing-ledger-row-390x844');await p.close()}
ok(errs.length===0,'no page errors '+errs.join(' | '));
console.log(`trust ui: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
