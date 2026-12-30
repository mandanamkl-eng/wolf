// ChatGPT retest of build 9200 (18 Dec 2026): the 6 priority items, against THIS build. Fixed clock and data; fake keys only;
// every eToro call goes to a local mock (no network, no account, no order leaves the test).
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8')
 /* made-up symbols have no candles, so the second price source is given here; the real check is tested in science_release_test.js */
 .replace('function sourceCheck(t){','function sourceCheck(t){if(/^(TEST|ZZT|ZZQ)$/.test(t))return {ok:true,fixture:true};');const b=await chromium.launch();const errs=[];
const ny=s=>{const d=new Date(s+':00Z');const o=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',timeZoneName:'shortOffset'}).formatToParts(d).find(x=>x.type==='timeZoneName').value.match(/GMT([+-]\d+)/);return d.getTime()-(+o[1])*36e5};
const M={open:{TEST:{kind:'stocks',sig_d:'2026-12-17',px:100,stop:95,tg:105}},closed:[],wk:{},intense:{open:null},start:'2026-12-16',mkt:{ok:true},view:{TEST:{px:100}}};
const ctx=await b.newContext({viewport:{width:390,height:1200},serviceWorkers:'block'});await ctx.clock.install({time:ny('2026-12-18T09:45')});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.route(/data\/m4\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(M)}));
await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_inst','1')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2500);
await p.evaluate(m=>{__wt.M4=m},M);const PID='TEST|m4|2026-12-17';
const fresh=()=>p.evaluate(()=>{const n=Date.now();__wt.D.at=new Date(n-60e3).toISOString();window.PXL.TEST=100;delete window.PXT.TEST;pxTake('TEST',100,n-30e3,'test')});
await fresh();
// ---- item 1: TEST removed from the scan -> EXPIRED everywhere, never BUY NOW from the card's stored price
ok(await p.evaluate(pid=>oppState('TEST',pid,100,102.5).k,PID)==='READY','item 1 baseline: valid signal is READY');
const r1=await p.evaluate(pid=>{const o=__wt.M4.open.TEST;delete __wt.M4.open.TEST;const a={pill:oppPill('TEST',pid,100,102.5),st:pidState(pid),k:oppState('TEST',pid,100,102.5).k};__wt.M4.open.TEST=o;return a},PID);
ok(r1.k==='EXPIRED'&&r1.st==='exp'&&/EXPIRED/i.test(r1.pill)&&!/BUY NOW/.test(r1.pill),'item 1: removed signal = EXPIRED on the card and in the state '+JSON.stringify(r1));
const r1b=await p.evaluate(pid=>{const o=__wt.M4.open.TEST;__wt.M4.open.TEST=Object.assign({},o,{sig_d:'2026-12-16'});const a=oppState('TEST',pid,100,102.5).k;__wt.M4.open.TEST=o;return a},PID);
ok(r1b==='EXPIRED','item 1: replaced signal (new version) = EXPIRED for the old id: '+r1b);
// ---- item 2: decision re-checked right before sending; 0 order requests when it is no longer READY
const ETP=await p.evaluate(()=>__wt.ETPROXY());const calls=[];await p.route(u=>String(u).startsWith(ETP),async r=>{const b=JSON.parse(r.request().postData()||'{}');calls.push(b.op);
  if(b.op==='find'){await p.clock.setSystemTime(ny('2026-12-18T10:01'));return r.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,data:{items:[{symbol:'TEST',instrumentId:7}]}})})}   // the lookup takes us past 10:00
  if(b.op==='portfolio')return r.fulfill({contentType:'application/json',body:JSON.stringify(PORT)});
  return r.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,data:{orderId:1}})})});
let PORT={ok:true,data:{clientPortfolio:{positions:[]}}};
await p.evaluate(()=>{localStorage.setItem('wt_etoro',JSON.stringify({api:'FAKE-TEST',usr:'FAKE-TEST',env:'demo'}));localStorage.removeItem('wt_eti')});
const r2=await p.evaluate(async pid=>{const r=await __wt.etBuy(pid,100,()=>{});return r},PID);
ok(!r2.ok&&r2.gate&&!calls.includes('buy')&&/Not sent/.test(r2.msg),'item 2: window closed during the lookup -> no buy request, reason shown '+JSON.stringify(r2)+' calls '+calls);
await p.clock.setSystemTime(ny('2026-12-18T09:45'));await fresh();
const r2b=await p.evaluate(pid=>{window.PXL.TEST=94;delete window.PXT.TEST;pxTake('TEST',94,Date.now()-10e3,'test');return __wt.etGate(pid)},PID);
ok(/Not sent/.test(r2b||''),'item 2: under the stop at confirm -> not sent: '+r2b);
await fresh();
// ---- item 3: eToro check belongs to one account
const r3=await p.evaluate(async()=>{const P_=__wt.POS;for(const k in P_)delete P_[k];
  P_['AAA|m4|2026-12-17']={px:10,ts:1,et:{env:'demo',positionId:555,instrumentId:1}};
  localStorage.setItem('wt_etoro',JSON.stringify({api:'FAKE-TEST',usr:'FAKE-TEST',env:'demo'}));__wt.ETR=null;const a=await __wt.etRecon(true);
  localStorage.setItem('wt_etoro',JSON.stringify({api:'FAKE-TEST',usr:'FAKE-TEST',env:'real'}));const b=await __wt.etRecon(false);
  return {a:{env:a.env,gone:a.gone.length},b:{env:b.env,gone:b.gone.length,ok:b.ok.length,acctDiff:a.acct!==b.acct},html:etReconHTML()}});
ok(r3.a.env==='demo'&&r3.a.gone===1,'item 3: demo check sees the demo trade '+JSON.stringify(r3.a));
ok(r3.b.env==='real'&&r3.b.acctDiff&&r3.b.gone===0&&r3.b.ok===0,'item 3: switching to real = fresh check, demo trade not matched '+JSON.stringify(r3.b));
const r3c=await p.evaluate(async()=>{localStorage.setItem('wt_etoro',JSON.stringify({api:'FAKE-TEST',usr:'FAKE-TEST',env:'demo'}));await __wt.etRecon(true);return etReconHTML()});
ok(/verify the execution/i.test(r3c)&&!/record the sale/i.test(r3c),'item 3: missing position says verify the execution, not record the sale');
await p.evaluate(()=>{localStorage.removeItem('wt_etoro');const P_=__wt.POS;for(const k in P_)delete P_[k]});
// ---- item 4: freshness
const r4=await p.evaluate(pid=>{const n=Date.now(),o={};__wt.D.at=new Date(n+20*36e5).toISOString();o.future=dataFresh();o.futK=decide(pid).k;
  __wt.D.at=new Date(n-60e3).toISOString();o.ok=dataFresh();
  window.PXL.TEST=100;delete window.PXT.TEST;pxTake('TEST',100,n-7*60e3,'test');o.k7=decide(pid).k;
  delete window.PXT.TEST;pxTake('TEST',100,n-5*60e3,'test');o.k5=decide(pid).k;
  o.old=pxTake('TEST',99,n-9*60e3,'test');delete window.PXT.TEST;o.undated=pxTake('TEST',100,null,'test');o.kU=decide(pid).k;
  window.PXT.ZZZ={ts:n-1e3,src:'bn'};o.stl=statusLine();delete window.PXT.ZZZ;return o},PID);
ok(r4.future===false&&r4.futK==='DELAYED','item 4: a scan time in the future is not fresh '+JSON.stringify(r4));
ok(r4.ok&&r4.k7==='DELAYED'&&r4.k5==='READY','item 4: stock price 7 min old = DELAYED, 5 min = READY (limit 6 min)');
ok(r4.old===false,'item 4: an older price never replaces a newer one');ok(r4.kU==='DELAYED','item 4: undated price = not fresh');
ok(/latest quote/.test(r4.stl)&&/needed prices fresh/.test(r4.stl)&&!/prices \d+\s?s old/.test(r4.stl),'item 4: status line says latest quote + needed prices fresh');
const r4b=await p.evaluate(async()=>{const a=__wt.D.at;const old=JSON.parse(JSON.stringify({at:new Date(Date.now()-50*60e3).toISOString(),items:{}}));
  const f=window.fetch;window.fetch=async u=>String(u).includes('data/elc.json')?new Response(JSON.stringify(old)):f(u);await wtRetry();window.fetch=f;return __wt.D.at===a});
ok(r4b,'item 4: an older scan file never replaces the newer one');
await fresh();
// ---- item 5: home reason lists both; max 2 new BUYs a day
const r5=await p.evaluate(()=>{const G=__wt.GATE;G.nodata=0;G.expired=['OLD'];G.session=['NEW'];G.stale=[];G.price=[];return gateWhy()});
ok(/OLD/.test(r5)&&/NEW/.test(r5)&&/US open/.test(r5),'item 5: OLD expired + NEW waiting are both named: '+r5.replace(/<[^>]+>/g,''));
const r5b=await p.evaluate(()=>{localStorage.removeItem('wt_bday');const X=n=>[n,'M4',{},n+'|m4|2026-12-17'];const a=dayCap([X('A'),X('B'),X('C')]).map(x=>x[0]).join(',');
  const b=dayCap([X('B'),X('C')]).map(x=>x[0]).join(',');return {a,b}});
ok(r5b.a==='A,B'&&r5b.b==='B','item 5: after skipping A the list does not pull in C (max 2 new BUYs a day) '+JSON.stringify(r5b));
// ---- item 6: sale written atomically; manual buy needs a real price
const r6=await p.evaluate(()=>{__wt.ledgerReset();const P_=__wt.POS;for(const k in P_)delete P_[k];P_['ZZ|own|1']={px:10,amt:100,cur:'$',ts:1,own:1,t:'ZZ'};__wt.posSave();
  const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='wt_pos')throw new Error('full');return set.call(this,k,v)};
  window.alert=()=>{};askSold('ZZ|own|1');const m=document.getElementById('sheet');m.querySelector('#mtP').value='12';m.querySelector('#mtS').click();
  Storage.prototype.setItem=set;const s=document.getElementById('sheet');if(s)s.remove();
  return {open:!!__wt.POS['ZZ|own|1'],done:__wt.DONE.length,ls:JSON.parse(localStorage.getItem('wt_done')||'[]').length,pos:!!JSON.parse(localStorage.getItem('wt_pos')||'{}')['ZZ|own|1']}});
ok(r6.open&&r6.done===0&&r6.ls===0&&r6.pos,'item 6: wt_pos write fails -> sale not booked, trade still open (also after reload) '+JSON.stringify(r6));
const r6b=await p.evaluate(pid=>{const P_=__wt.POS;for(const k in P_)delete P_[k];__wt.posSave();askBought(pid,'past');const m=document.getElementById('sheet');m.querySelector('#mtDt').value='2026-12-17';m.querySelector('#mtPx').value='';m.querySelector('#mtA').value='100';m.querySelector('#mtY').click();
  const a={saved:!!__wt.POS[pid],still:!!document.getElementById('sheet')};m.querySelector('#mtPx').value='99.5';m.querySelector('#mtY').click();a.px=(__wt.POS[pid]||{}).px;return a},PID);
ok(!r6b.saved&&r6b.still&&r6b.px===99.5,'item 6: manual buy with an empty price is refused (no estimate), a real price is saved '+JSON.stringify(r6b));
// ---- review 7600 §4: 4h stock windows stay inside the real NYSE session (16:00 NY; 13:00 on 24 Dec)
const r7=await p.evaluate(()=>{const ms=__wt.nyMs;return {a:phWhen(new Date(ms('2026-12-18 13:30')),'4h',true,true),b:phWhen(new Date(ms('2026-12-24 09:30')),'4h',true,true),
  nx:stockStep(ms('2026-12-24 09:30'),'4h',1).getTime()===ms('2026-12-28 09:30')}});
ok(/19:30–22:00/.test(r7.a)&&/15:30–19:00/.test(r7.b)&&r7.nx,'7600 §4: 18 Dec 19:30–22:00 Oslo, 24 Dec 15:30–19:00 Oslo, no 13:30 bar on 24 Dec '+JSON.stringify(r7));
// ---- review 7600 §2: WOLF Trend (M4) losses are in the headline; performance table present
const r8=await p.evaluate(()=>{const a=[{r:1,why:'target',exit_at:'2026-12-10T20:00:00Z'},{r:1,why:'target',exit_at:'2026-12-11T20:00:00Z'},{r:-15,why:'stop',d:'2026-12-12'}];const s=perfStats(a);const h=perfHtml(a);return {n:s.n,win:Math.round(s.win),dd:+s.dd.toFixed(1),pf:+s.pf.toFixed(3),mx:s.mx,h:/Profit factor/.test(h)&&/Deepest fall/.test(h)&&/Test account/.test(h)&&!/Net after costs/.test(h)}});
// panel 19 Dec 2026: percentages are not added up any more; the account line is a test account with 10% in every trade (so -15.2% on one trade = -1.5% on the account)
ok(r8.n===3&&r8.win===67&&r8.mx===1&&r8.dd<-1.4&&r8.dd>-2&&r8.h,'7600 §2: 3 trades incl. the -15% one: '+JSON.stringify(r8));
{const big=await p.evaluate(()=>{const a=[];for(let i=0;i<400;i++)a.push({r:-20,why:'stop',d:'2026-12-12'});const s=perfStats(a);return [s.net,s.dd]});ok(big[0]>-100&&big[1]>-100,'panel 19 Dec: 400 losing trades can never show a loss or a fall beyond -100%: '+JSON.stringify(big))}
ok(/all=\[\.\.\.cl,\.\.\.jc,\.\.\.m4c\]/.test(require('fs').readFileSync(process.argv[2]||WOLF_INDEX,'utf8')),'7600 §2: headline list includes WOLF Trend (M4)');
// ---- review 7600 §3: dead prices show the status line even when the scan is fresh (Simple)
const r9=await p.evaluate(()=>{localStorage.setItem('wt_lvl','beg');setLvl('beg');__wt.D.at=new Date(Date.now()-60e3).toISOString();for(const k in window.PXT)delete window.PXT[k];const w=document.createElement('div');w.innerHTML=statusLine();const d=w.firstElementChild;return d?d.style.display:'none?'});
ok(r9!=='none','7600 §3: no live prices -> status line visible in Simple ('+r9+')');
ok(!errs.length,'no page errors '+errs.join(' | '));
console.log(`retest 9200: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
