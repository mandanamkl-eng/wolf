const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const b=await chromium.launch();const p=await b.newPage({viewport:{width:390,height:1400},serviceWorkers:'block'});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const H=fs.readFileSync('/home/claude/w2/index.html','utf8');let bodies=[];
const M4={start:'2026-12-08',open:{NVDA:{kind:'stocks',sig_d:'2026-12-07',px:180,r2:3.1},KO:{kind:'stocks',sig_d:'2026-12-01',px:70,entry:69.5,entry_d:'2026-12-02',days:3},AMD:{kind:'stocks',sig_d:'2026-11-28',px:200,entry:198,entry_d:'2026-12-01',days:5,sell_d:'2026-12-07',why:'signal'}},
 intense:{open:{sig_d:'2026-12-05',px:600}},closed:[{t:'AAPL',kind:'stocks',sig_d:'2026-11-01',entry_d:'2026-11-02',entry:200,exit_d:'2026-11-06',exit:205,r:2.3,why:'signal'},{t:'MU',kind:'stocks',sig_d:'2026-12-08',entry_d:'2026-12-08',entry:100,exit_d:'2026-12-09',exit:99,r:-1.2,why:'signal'}],cands:[[2.1,'TSLA'],[4,'META']]};
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.route(/data\/m4\.json/,r=>r.fulfill({body:JSON.stringify(M4),contentType:'application/json'}));
await p.route(/wolf-push.*\/sub$/,r=>{bodies.push(JSON.parse(r.request().postData()));r.fulfill({body:'{"ok":true}',contentType:'application/json'})});
await p.addInitScript(()=>{try{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_push','1')}catch(e){}
  const sub={endpoint:'https://push.example/t',toJSON(){return {endpoint:this.endpoint,keys:{p256dh:'p',auth:'a'}}}};
  Object.defineProperty(navigator,'serviceWorker',{value:{ready:Promise.resolve({pushManager:{getSubscription:async()=>sub},showNotification(){}}),register(){return Promise.resolve()}},configurable:true});window.PushManager=function(){}});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(800);
ok(await p.$('[data-pg="sig"]'),'Signals tab in the menu');await p.click('[data-pg="sig"]');await p.waitForTimeout(800);
const t=await p.evaluate(()=>document.getElementById('view').innerText);
for(const w of ['WOLF M4','WOLF 90','INTENSE BUY','M4 Crypto','Which one should I use?','NVDA','Buy at the next open','KO','holding','AMD','SELL at the next open','QQQ','Record','TSLA'])ok(t.includes(w),'page shows '+w);
await p.screenshot({path:'sig1.png',fullPage:true});
const n=await p.$$eval('#view [data-bought]',x=>x.length);ok(n===3,'3 I-bought buttons (NVDA, KO, QQQ) '+n);
await p.click('#view [data-bought="NVDA|m4|2026-12-07"]');await p.waitForTimeout(400);
ok(bodies.length&&bodies[bodies.length-1].pos.includes('NVDA|m4|2026-12-07'),'NVDA M4 trade id sent to server');
ok((await p.evaluate(()=>document.getElementById('view').innerText)).includes('my trade'),'marked as my trade');
await p.click('[data-pg="trade"]');await p.waitForTimeout(600);const h=await p.evaluate(()=>document.getElementById('mtc')?document.getElementById('mtc').innerText:'');
ok(h.includes('NVDA'),'home My trades shows the M4 trade');
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/?buy='+encodeURIComponent('QQQ|m4x|2026-12-05'),{waitUntil:'networkidle'});await p.waitForTimeout(900);ok(!!(await p.$('#mtY')),'INTENSE alert opens the question');
ok(errs.length===0,'no page errors '+errs.join(';'));console.log(`m4 app: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
