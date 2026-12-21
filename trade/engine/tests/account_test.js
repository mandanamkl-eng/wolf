// Next-release preview (21 Dec 2026): account basics (account.js) + fail-closed checks.
// Run: WOLF_TEST_DATA=<snapshot> node -r ./_offline.js account_test.js ../../index.html   (SHOTS=<dir> also saves screenshots)
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const T0=Date.parse('2026-12-17T15:00:00Z');
const SH=process.env.SHOTS;if(SH)fs.mkdirSync(SH,{recursive:true});
const J=o=>({contentType:'application/json',body:JSON.stringify(o)});
async function mk(w,h,o={}){const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block',colorScheme:o.dark===false?'light':'dark',acceptDownloads:true});
  await ctx.clock.install({time:T0});const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
  await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
  await p.route(/data\/px\.json/,r=>r.fulfill(J({at:o.pxAt||new Date(T0-60e3).toISOString(),ses:'reg',px:{}})));
  await p.route(/data\/elc\.json/,r=>o.elcBad?r.fulfill({status:500,body:'x'}):r.fulfill(J({at:o.elcAt||new Date(T0-600e3).toISOString(),n:0,items:{}})));
  await p.addInitScript(l=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_wtest','1');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_look',l)},o.dark===false?'light':'dark');
  await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2200);return p}
const shot=(p,n)=>SH?p.screenshot({path:SH+'/'+n+'.png'}):0;
// 1 welcome on first run
let p=await mk(390,844);
ok(await p.locator('#sheet #wlBeg').count()===1,'welcome shows on first run');
let t=await p.locator('#sheet').innerText();
ok(/No result is promised/.test(t)&&/Guest/.test(t)&&/needs backend\/access/.test(t),'welcome: no profit promise, guest + needs-backend label');
ok(!/profit guaranteed|risk.free|guaranteed/i.test(t.replace(/No result is promised/,'')),'welcome has no guarantee wording');
await shot(p,'welcome-390-dark');
await p.click('#wlPro');await p.waitForTimeout(500);
ok(await p.evaluate(()=>localStorage.getItem('wt_lvl'))==='pro'&&await p.evaluate(()=>localStorage.getItem('wt_guest'))==='1','Pro level + guest flag stored');
ok(await p.locator('#sheet').count()===0,'welcome closes');
await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(2000);
ok(await p.locator('#sheet #wlBeg').count()===0,'welcome does not repeat');
// 2 settings rows -> sheets
await p.evaluate(()=>setSheet());await p.waitForTimeout(300);
t=await p.locator('#sheet').innerText();ok(/Account/.test(t)&&/Privacy and my data/.test(t)&&/Help and status/.test(t),'settings has Account / Privacy / Help rows');
await p.click('[data-st=acct]');await p.waitForTimeout(200);t=await p.locator('#sheet').innerText();
ok(/Guest on this device/.test(t)&&/needs backend\/access/.test(t),'account sheet is honest (guest, needs backend)');
ok(await p.locator('#sheet input[type=password],#sheet input[type=email]').count()===0,'no fake password/email fields');
await shot(p,'account-390-dark');
// 3 privacy: export excludes secrets, delete wipes
await p.evaluate(()=>{localStorage.setItem('wt_pos','{"A":1}');localStorage.setItem('wt_etk','SECRETKEY');localStorage.setItem('wt_pin','HASH');localStorage.setItem('wt_fav','["NVDA"]')});
await p.evaluate(()=>wtAcct.privacy());await p.waitForTimeout(200);
const dl=p.waitForEvent('download');await p.click('#pvEx');const d=await dl;const js=fs.readFileSync(await d.path(),'utf8');
ok(/wt_pos/.test(js)&&/NVDA/.test(js),'export holds trades + watchlist');ok(!/SECRETKEY|"wt_pin"|HASH/.test(js),'export never holds key material or PIN hash');
await shot(p,'privacy-390-dark');
await p.click('#pvDel');await p.waitForTimeout(200);ok(/cannot be undone/.test(await p.locator('#sheet').innerText()),'delete asks for confirmation');
await p.click('#dlNo');await p.waitForTimeout(200);ok(await p.evaluate(()=>localStorage.getItem('wt_pos'))==='{"A":1}','cancel keeps data');
await p.click('#pvDel');await p.click('#dlYes');await p.waitForLoadState('networkidle');await p.waitForTimeout(600);
ok(await p.evaluate(()=>localStorage.getItem('wt_pos')===null&&localStorage.getItem('wt_etk')===null&&localStorage.getItem('wt_fav')===null),'delete wipes trades, keys, watchlist');
// 4 help + status states
await p.evaluate(()=>wtAcct.help());await p.waitForTimeout(200);ok(await p.locator('#sheet details').count()>=6,'FAQ has entries');await shot(p,'help-390-dark');
await p.evaluate(()=>wtAcct.status());await p.waitForTimeout(800);t=await p.locator('#sheet').innerText();ok(/fresh/.test(t),'status: fresh files say fresh | '+t.replace(/\s+/g,' ').slice(0,120));await shot(p,'status-390-dark');
const A=await p.evaluate(()=>{const n=Date.now(),a=wtAcct.ageState;return [a(new Date(n-5*6e4).toISOString(),n,30).s,a(new Date(n-3*36e5).toISOString(),n,30).s,a('garbage',n,30).s,a(new Date(n+3*36e5).toISOString(),n,30).s,a(undefined,n,30).s]});
ok(A.join()==='fresh,old,unknown,unknown,unknown','ageState: fresh/old/unknown/future=unknown/missing=unknown | '+A);
ok(p.errs.length===0,'no page errors | '+p.errs.join(';'));
// 5 stale / unknown feed: status says so, never "all fresh"
let q=await mk(390,844,{elcAt:new Date(T0-5*36e5).toISOString(),pxAt:new Date(T0-5*36e5).toISOString()});await q.evaluate(()=>{localStorage.setItem('wt_welcomed','1')});
await q.evaluate(()=>wtAcct.status());await q.waitForTimeout(800);t=await q.locator('#sheet').innerText();ok(/old/.test(t)&&/WAIT/.test(t)&&!/All data is fresh/.test(t),'stale feed: status old + WAIT notice');
q=await mk(390,844,{elcBad:true,pxAt:'nonsense'});await q.evaluate(()=>{localStorage.setItem('wt_welcomed','1')});await q.evaluate(()=>wtAcct.status());await q.waitForTimeout(800);t=await q.locator('#sheet').innerText();
ok(/unknown/.test(t)&&!/All data is fresh/.test(t)&&!/✅ fresh/.test(t),'unknown feed (500 / bad time): shown as unknown, never fresh');
// 7 responsive + light/dark welcome shots (no horizontal overflow)
for(const [w,h] of [[320,640],[390,844],[768,1024],[1320,900]])for(const dark of [true,false]){const s=await mk(w,h,{dark});
  ok(await s.locator('#sheet #wlBeg').count()===1,'welcome at '+w+(dark?' dark':' light'));
  const ov=await s.evaluate(()=>{const e=document.querySelector('#sheet .sum');const r=e.getBoundingClientRect();return [document.documentElement.scrollWidth>innerWidth+1,r.left<0||r.right>innerWidth+1]});
  ok(!ov[0]&&!ov[1],'no overflow at '+w+(dark?' dark':' light'));await shot(s,'welcome-'+w+(dark?'-dark':'-light'));
  await s.click('#wlBeg');await s.waitForTimeout(400);await shot(s,'home-'+w+(dark?'-dark':'-light'));
  await s.evaluate(()=>setSheet());await s.waitForTimeout(300);await shot(s,'settings-'+w+(dark?'-dark':'-light'));await s.context().close()}
await b.close();console.log('account test: '+P+' passed, '+F+' failed');process.exit(F?1:0)})();
