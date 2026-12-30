// 23 Dec 2026 (design thread + coordinator): the preview reads data/claims.json from the server, and that file is written by the LIVE engine, which
// still has the older table (Swing 3,141 / 69% / +0.68%, three stars 1,025 / 65%, no "buy", no "why", no "rev"). The app must not show those numbers:
// a served file whose rev is older than the built-in table's does not decide tested numbers, who may buy, or the watch reasons.
// fixture/claims_main_23dec.json is the output of main's claims.py of that day on an empty data folder (no live trades in it).
// Run: WOLF_TEST_DATA=<data> node -r ./_offline.js claims_old_file_test.js ../../index.html
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};const b=await chromium.launch();
const OLD=JSON.parse(fs.readFileSync(path.join(__dirname,'fixture','claims_main_23dec.json'),'utf8'));
ok(OLD.rev===undefined&&OLD.models.swing.test.n===3141&&OLD.models.swing.test.win===69&&OLD.models['4h'].test.n===1025&&OLD.models['4h'].buy===undefined,'the fixture is the old served file (no rev, Swing 3,141 / 69%, three stars 1,025, no buy field)');
const run=async file=>{const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.addInitScript(()=>{try{localStorage.setItem('wt_inst','1');localStorage.setItem('wt_gd','0');localStorage.setItem('wt_lvl','pro')}catch(e){}});
 await p.route(/data\/claims\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(file)}));
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/index.html');await p.waitForTimeout(3500);
 const r=await p.evaluate(()=>{const tx=h=>String(h).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');return {rev:__wt.clRev(),sw:__wt.clT('swing'),h4:__wt.clT('4h'),say:[__wt.lookSay('swing'),__wt.lookSay('4h'),__wt.lookSay('4hb'),__wt.lookSay('crypto')],buy:['swing','crypto','4h','4hb','tps','intense'].map(k=>__wt.ruleBuy(k)),line:['swing','4h','4hb'].map(k=>tx((__wt.clLine(k).match(/<summary>(.*?)<\/summary>/)||[])[1])),pass:__wt.rulePass(['PFE','4h',{},'x']),other:Object.keys((window.__clm&&window.__clm())||{}).length}});
 r.errs=p.errs;
 // on screen: the Signals page lists the rule cards with these lines
 await p.locator('#nav button',{hasText:'Signals'}).click();await p.waitForTimeout(1500);r.page=await p.evaluate(()=>document.getElementById('view').textContent);await ctx.close();return r};
// 1. the old served file
let r=await run(OLD);
ok(r.rev[2]===true&&r.rev[1]==null,'the app knows the served file is older than its table | '+JSON.stringify(r.rev));
ok(r.sw.n===3143&&r.sw.win===68&&r.sw.avg===0.53&&r.h4.n===876&&r.h4.win===60&&r.h4.avg===0.67,'tested numbers are the new ones (Swing 3,143 / 68% / +0.53%, three stars 876 / 60% / +0.67%), not the served 3,141 / 69% and 1,025 / 65% | '+JSON.stringify([r.sw.n,r.sw.win,r.sw.avg,r.h4.n,r.h4.win,r.h4.avg]));
ok(/^It did not clearly beat buying on any day\. In the test it won 68 of 100, \+0\.53%/.test(r.say[0])&&/^It did not beat buying on any day\. In the test it won 60 of 100/.test(r.say[1])&&/^It is tested on 2\.7 years only\./.test(r.say[2])&&/^It did not clearly beat buying on any day\./.test(r.say[3]),'the watch reasons are there | '+r.say.join(' | ').slice(0,260));
ok(r.buy.join()==='false,false,false,false,true,false'&&r.pass===false,'who may buy is decided by the built-in table: only WOLF 90 passes the bar, Trend 4h three stars does not | '+r.buy.join());
ok(r.line[1]==='Past test: 60% won, +0.67% a trade after 0.2% costs. It did not beat buying on any day.'&&/68% won, \+0\.53% a trade after 0\.2% costs\. It did not clearly beat/.test(r.line[0]),'the rule lines say the same | '+r.line.join(' | '));
ok(!/3,141|1,025 trades|69% closed in profit/.test(r.page),'nothing of the old table is on the Signals page');ok(!r.errs.length,'no page errors '+r.errs.join('|'));
// 2. a served file with the current stamp is used (so the engine can correct numbers later without a new app)
const NEW=JSON.parse(JSON.stringify(OLD));r=await run(Object.assign(NEW,{rev:'2099-01-01'}));
ok(r.rev[2]===false&&r.sw.n===3141&&r.sw.win===69,'a served file with a newer stamp decides its own numbers | '+JSON.stringify([r.rev,r.sw.n,r.sw.win]));
ok(r.buy.join()==='false,false,false,false,false,false','and a rule it does not mark "buy" is never bought | '+r.buy.join());
console.log(`claims old file: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
