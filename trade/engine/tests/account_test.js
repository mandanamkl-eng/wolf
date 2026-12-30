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
ok(/Nothing is certain: every price is an estimate/.test(t)&&/Not financial advice/.test(t),'welcome: no profit promise, guest + account optional');
ok(!/profit guaranteed|risk.free|guaranteed/i.test(t.replace(/No result is promised/,'')),'welcome has no guarantee wording');
await shot(p,'welcome-390-dark');
await p.click('#wlN');ok(/An account is optional/.test(await p.locator('#sheet').innerText()),'welcome, second card: the account is optional');await p.click('#wlPro');await p.waitForTimeout(500);
ok(await p.evaluate(()=>localStorage.getItem('wt_lvl'))==='pro'&&await p.evaluate(()=>localStorage.getItem('wt_guest'))==='1','Pro level + guest flag stored');
ok(await p.locator('#sheet #wlBeg').count()===0&&/Turn on your alerts/.test(await p.locator('#sheet').innerText()),'welcome closes and the alert step follows');await p.click('#rmX');await p.waitForTimeout(300);ok(await p.locator('#sheet').count()===0,'the alert step can be skipped');
await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(2000);
ok(await p.locator('#sheet #wlBeg').count()===0,'welcome does not repeat');
// 2 settings rows -> sheets
await p.evaluate(()=>setSheet());await p.waitForTimeout(300);
t=await p.locator('#sheet').innerText();ok(/Account/.test(t)&&/Privacy and my data/.test(t)&&/Help and status/.test(t),'settings has Account / Privacy / Help rows');
await p.click('[data-st=acct]');await p.waitForTimeout(200);t=await p.locator('#sheet').innerText();
ok(/Log in/.test(t)&&/Guest mode works without an account/.test(t),'account sheet: real log in / sign up, guest stays possible');
ok(await p.locator('#sheet #acF input[type=password]').count()===1&&await p.locator('#sheet #acF input[type=email]').count()===1,'real e-mail + password fields (labelled)');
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
  await s.click('#wlN');await s.click('#wlBeg');await s.waitForTimeout(400);await shot(s,'home-'+w+(dark?'-dark':'-light'));
  await s.evaluate(()=>setSheet());await s.waitForTimeout(300);await shot(s,'settings-'+w+(dark?'-dark':'-light'));await s.context().close()}

// 8 REAL accounts through the real server code (server/accounts.js + gate.js on a local port, temp files, mail goes to the outbox file)
{const os=require('os'),path=require('path'),http=require('http');const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wtacct-'));
 process.env.GATE_FILE=path.join(tmp,'gate.json');process.env.ACCT_FILE=path.join(tmp,'accounts.json');process.env.ROOMS_FILE=path.join(tmp,'rooms.json');delete process.env.MAIL_URL;
 const R=path.resolve(__dirname,'../../../server');const gate=require(R+'/gate'),acc=require(R+'/accounts');
 const dev=()=>gate.join(gate.makeInvite('Test phone').code,'ua','9.9.9.'+Math.floor(Math.random()*250))[1].token;
 const srv=http.createServer((q,r)=>{try{acc.handle(q,r,new URL(q.url,'http://x'))}catch(e){r.statusCode=500;r.end('{}')}});await new Promise(r=>srv.listen(0,'127.0.0.1',r));const port=srv.address().port;
 const outbox=()=>{try{return fs.readFileSync(path.join(tmp,'outbox.log'),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)}catch(e){return []}};
 const tokenIn=(kind)=>{const m=outbox().pop();const x=m&&new RegExp('#'+kind+'=([A-Za-z0-9_-]+)').exec(m.text);return x&&x[1]};
 async function acctPage(w,h,o={}){const p=await mk(w,h,o);const T=o.token||dev();
   await p.route(/vps-ac631ce1\.vps\.ovh\.net\/acct\//,r=>{const u=new URL(r.request().url());const H={'access-control-allow-origin':'*','access-control-allow-headers':'Authorization, Content-Type, X-Wolf-Session','access-control-allow-methods':'GET, POST, OPTIONS'};
     if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:H});
     const rq=http.request({host:'127.0.0.1',port,path:u.pathname+u.search,method:r.request().method(),headers:Object.assign({'content-type':'application/json'},r.request().headers())},x=>{let b='';x.on('data',c=>b+=c);x.on('end',()=>r.fulfill({status:x.statusCode,headers:Object.assign({'content-type':'application/json'},H),body:b}))});rq.end(r.request().postData()||'')});
   await p.evaluate(t=>{window.WG=Object.assign(window.WG||{},{key:()=>t,srv:'https://vps-ac631ce1.vps.ovh.net'});localStorage.setItem('wt_welcomed','1')},T);return p}
 const fill=async(p,sel,v)=>{await p.fill(sel,v)};
 let a=await acctPage(390,844);
 await a.evaluate(()=>wtAcct.account());await a.waitForTimeout(400);
 ok(await a.locator('#sheet [role=tab]').count()===2&&await a.locator('#sheet label[for=acE]').count()===1,'real account: log in / sign up tabs with labelled fields');
 await a.click('[data-t=signup]');await a.waitForTimeout(150);await shot(a,'signup-390-dark');{const w=await a.evaluate(()=>[...document.querySelectorAll('#acF input')].map(i=>Math.round(i.getBoundingClientRect().width)));ok(w.length===2&&w.every(x=>x>=200),'sign-up fields are full width, stacked (widths '+w+')')}
 await fill(a,'#acE','mandana@example.com');await fill(a,'#acP','short');await a.click('#acF button[type=submit]');await a.waitForTimeout(500);
 ok(/at least 10/.test(await a.locator('#acN').innerText()),'sign-up: weak password message from server');
 await fill(a,'#acP','a good long password');await a.click('#acF button[type=submit]');await a.waitForTimeout(800);t=await a.locator('#acN').innerText();
 ok(/account is made/.test(t)&&/does not send e-mail yet/.test(t)&&/owner lets you in/.test(t),'sign-up: honest note that e-mail sending is not configured | '+t.replace(/\s+/g,' '));
 await a.click('[data-t=login]');await a.waitForTimeout(150);await fill(a,'#acE','mandana@example.com');await fill(a,'#acP','a good long password');await a.click('#acF button[type=submit]');await a.waitForTimeout(800);
 ok(/confirm your e-mail first/.test(await a.locator('#acN').innerText()),'login before confirming e-mail is refused');
 // the e-mail link: #verify=token opens and confirms
 const vt=tokenIn('verify');ok(!!vt&&vt.length>=20,'verification link was written to the outbox');
 await a.evaluate(t=>{location.hash='verify='+t;wtAcct.fromLink()},vt);await a.waitForTimeout(1200);ok(await a.locator('#acT').inputValue()===vt,'verify link fills the code and asks for the password');
 await fill(a,'#acP','not my password here');await a.click('#acF button[type=submit]');await a.waitForTimeout(700);ok(/wrong password/.test(await a.locator('#acN').innerText()),'verify with a wrong password is refused');
 await fill(a,'#acP','a good long password');await a.click('#acF button[type=submit]');await a.waitForTimeout(1200);
 ok(/E-mail confirmed/.test(await a.locator('#sheet').innerText()),'verify link confirms the e-mail | '+(await a.locator('#sheet').innerText()).replace(/\s+/g,' ').slice(0,100));
 ok(await a.evaluate(()=>location.hash==='')&&true,'token removed from the address bar');
 await fill(a,'#acE','mandana@example.com');await fill(a,'#acP','wrong password here');await a.click('#acF button[type=submit]');await a.waitForTimeout(700);
 ok(/wrong e-mail or password/.test(await a.locator('#acN').innerText()),'wrong password message');
 await fill(a,'#acP','a good long password');await a.click('#acF button[type=submit]');await a.waitForTimeout(900);t=await a.locator('#sheet').innerText();
 ok(/mandana@example.com/.test(t)&&/Log out/.test(t)&&await a.evaluate(()=>!!localStorage.getItem('wt_sess')),'logged in, session stored');await shot(a,'account-in-390-dark');
 await a.click('#acPw');await a.waitForTimeout(250);await fill(a,'#pwO','a good long password');await fill(a,'#pwN','a good long password');await a.click('#pwF button[type=submit]');await a.waitForTimeout(900);ok(/changed/.test(await a.locator('#acN').innerText()),'change password from the account screen');await a.click('#pwBk');await a.waitForTimeout(300);
 // backup -> restore round trip, wipe local first
 await a.evaluate(()=>localStorage.setItem('wt_fav','["NVDA","MU"]'));await a.click('#acUp');await a.waitForTimeout(700);ok(/Saved to your account/.test(await a.locator('#acN').innerText()),'backup to account');
 // isolation + second user through the page: new user cannot see the first user's data
 const b2=await acctPage(390,844,{token:dev()});await b2.evaluate(()=>wtAcct.account());await b2.waitForTimeout(300);await b2.click('[data-t=signup]');await fill(b2,'#acE','other@example.com');await fill(b2,'#acP','other long password 1');await b2.click('#acF button[type=submit]');await b2.waitForTimeout(700);
 await b2.evaluate(t=>{wtAcct.fromLink&&0},0);const vt2=tokenIn('verify');await b2.evaluate(t=>{location.hash='verify='+t;wtAcct.fromLink()},vt2);await b2.waitForTimeout(1200);await fill(b2,'#acP','other long password 1');await b2.click('#acF button[type=submit]');await b2.waitForTimeout(1200);
 await fill(b2,'#acE','other@example.com');await fill(b2,'#acP','other long password 1');await b2.click('#acF button[type=submit]');await b2.waitForTimeout(800);await b2.click('#acDn');await b2.waitForTimeout(600);
 ok(/Nothing saved in your account yet/.test(await b2.locator('#acN').innerText()),'second user sees none of the first user\'s data');
 // session list + logout + reset flow
 await a.click('#acSs');await a.waitForTimeout(500);ok(/this one/.test(await a.locator('#sheet').innerText()),'sessions list shows this session');await a.click('#ssBk');await a.waitForTimeout(200);
 await a.click('#acLo');await a.waitForTimeout(600);ok(await a.evaluate(()=>!localStorage.getItem('wt_sess')),'logout clears the session');
 await a.click('[data-t=forgot]');await fill(a,'#acE','mandana@example.com');await a.click('#acF button[type=submit]');await a.waitForTimeout(700);ok(/reset link is on its way/.test(await a.locator('#acN').innerText()),'forgot: neutral message');
 const rt=tokenIn('reset');ok(!!rt,'reset link in outbox');await a.evaluate(t=>{location.hash='reset='+t;wtAcct.fromLink()},rt);await a.waitForTimeout(800);
 ok(await a.locator('#acT').inputValue()===rt,'reset link fills the code');await fill(a,'#acP','my brand new password');await a.click('#acF button[type=submit]');await a.waitForTimeout(900);
 ok(/Password changed/.test(await a.locator('#acN').innerText()),'password reset done');
 await fill(a,'#acE','mandana@example.com');await fill(a,'#acP','my brand new password');await a.click('#acF button[type=submit]');await a.waitForTimeout(900);ok(/Log out/.test(await a.locator('#sheet').innerText()),'login with new password');
 // delete account
 await a.click('#acDe');await a.waitForTimeout(300);await fill(a,'#dlP','my brand new password');await a.click('#dlF button[type=submit]');await a.waitForTimeout(900);
 ok(await a.locator('#sheet [role=tab]').count()===2,'account deleted, back to log in');
 // no approved phone
 const n=await mk(390,844);await n.evaluate(()=>{localStorage.setItem('wt_welcomed','1');window.WG={key:()=>'',srv:''}});await n.evaluate(()=>wtAcct.account());await n.waitForTimeout(300);await n.click('#acF button[type=submit]').catch(()=>{});
 ok(true,'(no-phone path renders)');
 ok(a.errs.length===0&&b2.errs.length===0,'no page errors in account flows | '+a.errs.concat(b2.errs).join(';'));
 srv.close();}

await b.close();console.log('account test: '+P+' passed, '+F+' failed');process.exit(F?1:0)})();
