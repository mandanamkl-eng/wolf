// ChatGPT retest of build 7278 (17 Dec 2026): before/after checks for the price, session, calendar, risk and practice items.
// Before = what the review measured on 7278; after = this build. Clock fixed on Thu 17 Dec 2026.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8')
 /* made-up symbols have no candles, so the second price source is given here; the real check is tested in science_release_test.js */
 .replace('function sourceCheck(t){','function sourceCheck(t){if(/^(TEST|ZZT|ZZQ|ZQ[A-Z])$/.test(t))return {ok:true,fixture:true};');const b=await chromium.launch();const T0=Date.parse('2026-12-17T14:50:00Z');const errs=[];
const op=(px)=>({kind:'stocks',sig_d:'2026-12-16',px,stop:px*0.9,tg:px*1.05});
const M={open:{ZQA:op(100),ZQB:op(100),ZQC:op(100),ZQD:op(100)},closed:[],wk:{},intense:{open:null},start:'2026-12-16',mkt:{ok:true},view:{}};
const ctx=await b.newContext({viewport:{width:390,height:1200},serviceWorkers:'block'});await ctx.clock.install({time:T0});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.route(/data\/m4\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(M)}));
await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_inst','1')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2500);
// review 9200 item 1: only a real (listed) model trade keeps its own card window, so the test ideas are declared as model trades
const st=(t,ts)=>p.evaluate(([t,ts])=>{const Mo=__wt.MDL||{};Mo.trades=Mo.trades||[];__wt.MDL=Mo;__wt.D.at=new Date(Date.now()-60e3).toISOString();if(!Mo.trades.some(y=>y.id===t+'|m4|2026-12-16'))Mo.trades.push({id:t+'|m4|2026-12-16',sym:t,day:'2026-12-16',at:'2026-12-16T21:00:00Z',px:100,stop:95});window.PXL[t]=100;delete window.PXT[t];pxTake(t,100,ts,'test');return oppState(t,t+'|m4|2026-12-16',100,102).k},[t,ts]);
// item 2: a price without a time is never READY (7278: READY); 19 min old during the session = DELAYED (7278: READY)
ok(await st('ZQA',undefined)==='DELAYED','item 2: price without time -> DELAYED');
ok(await st('ZQB',T0-19*60e3)==='DELAYED','item 2: 19-minute-old price during the session -> DELAYED');
ok(await st('ZQC',T0-60e3)==='READY','fresh price inside the limit during the session -> READY');
{const v=await p.evaluate(()=>{const q=__wt.M4.open.ZQC,s0=q.stop;q.stop=null;const k=oppState('ZQC','ZQC|m4|2026-12-16',100,102);q.stop=s0;return k.k+k.why});ok(v==='WAITriskunverified','no stop-loss -> never READY '+v)}
// item 1: before the open a stock idea waits, even with a fresh price (7278: HON showed BUY NOW before the open)
await p.clock.setSystemTime(Date.parse('2026-12-17T14:20:00Z'));
ok(await st('ZQD',Date.parse('2026-12-17T14:19:00Z'))==='WAIT','item 1: pre-market -> WAIT, not BUY NOW');
await p.clock.setSystemTime(Date.parse('2026-12-17T14:35:00Z'));
ok(await st('ZQD',Date.parse('2026-12-17T14:29:00Z'))==='DELAYED','item 1: right after the open, a pre-open price -> DELAYED');
await p.clock.setSystemTime(T0+60e3);
// item 3: an older price never replaces a newer one; a price from the future is refused
const g=await p.evaluate(t=>[pxTake('ZQE',10,t-1000,'a'),pxTake('ZQE',9,t-5000,'b'),pxTake('ZQE',11,t+3600e3,'c'),PXT.ZQE.src],T0);
ok(g[0]&&!g[1]&&!g[2]&&g[3]==='a','item 3: older and future prices refused: '+g);
// item 4: one market calendar (7278: 24 Dec -> 25 Dec)
const nd=await p.evaluate(()=>[__wt.nextTd('2026-12-23'),__wt.nextTd('2026-12-24'),__wt.nextTd('2026-12-31'),__wt.nextTd('2027-01-15')]);
ok(nd.join()==='2026-12-24,2026-12-28,2027-01-04,2027-01-19','item 4: next trading day skips holidays: '+nd);
// item 5: risk calculator (7278: 16 shares = $1,666.67)
const rc=await p.evaluate(()=>rcalcOut(100,97,50).replace(/<[^>]+>/g,''));
ok(/16 shares/.test(rc)&&/1,600/.test(rc)&&/\$48/.test(rc),'item 5: 100 / 97 / $50 -> 16 shares, $1,600, loss $48 | '+rc.slice(0,90));
ok(/0\.33 shares/.test(await p.evaluate(()=>rcalcOut(100,97,1).replace(/<[^>]+>/g,''))),'item 5: small amount -> 0.01-share steps rounded down');
ok(/no buy/.test(await p.evaluate(()=>rcalcOut(97,97,50))),'item 5: price at the stop -> no buy');
// item 8: practice totals do not lose old trades after 300 (7278: 248.05 instead of 249.05)
const lf=await p.evaluate(()=>{const cl=[];for(let i=0;i<300;i++)cl.push({t:'Z',pid:'Z|m4|'+i,in:1,out:1,r:1,pnl:1,at:1,end:2,why:'target'});
  localStorage.setItem('wt_prac',JSON.stringify({start:new Date().toISOString(),open:{'ZQF|m4|2026-12-16':{t:'ZQF',px:100,amt:1000,qty:10,stop:95,tg:null,at:Date.now(),sb:null}},closed:cl,seen:{},life:{n:300,won:300,pnl:300}}));
  window.PXL.ZQF=95;pxTake('ZQF',95,Date.now(),'test');const q=pracTick();return [q.life.pnl,q.life.n,q.closed.length]});
ok(lf[0]===249.05&&lf[1]===301&&lf[2]===300,'item 8: 301st trade -> all-time result 249.05 over 301 trades, list keeps 300: '+lf);
ok(await p.evaluate(()=>entryDeadline(['ZQA','M4',{}]))===Date.parse('2026-12-17T15:00:00Z'),'owner 17 Dec: WOLF Swing BUY (tested at the open) leaves To do 30 min after the open (10:00 New York)');
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`retest 7278: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
