// App test (real page, real data): add trades, persistence, removal, "I bought" question, and what is sent to the push server
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:1300},serviceWorkers:'block'});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));const dlg=[];p.on('dialog',d=>{dlg.push(d.message());d.accept()});
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');let bodies=[];
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.route(/wolf-push.*\/sub$/,r=>{bodies.push(JSON.parse(r.request().postData()));r.fulfill({body:'{"ok":true}',contentType:'application/json'})});
await p.addInitScript(()=>{try{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');localStorage.setItem('wt_push','1');localStorage.setItem('wt_mtx','1')}catch(e){}
  const sub={endpoint:'https://push.example/test',toJSON(){return {endpoint:this.endpoint,keys:{p256dh:'p',auth:'a'}}}};
  Object.defineProperty(navigator,'serviceWorker',{value:{ready:Promise.resolve({pushManager:{getSubscription:async()=>sub},showNotification(){}}),register(){return Promise.resolve()}},configurable:true});window.PushManager=function(){};window.Notification={permission:'granted',requestPermission:async()=>'granted'}});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(800);
const syms=['BTC','ETH','SOL','NVDA','KO','AAPL','TSLA','EQNR','MOD','QQQ','btc-usd','amzn','PDD','SONY','MU','AMD','GOOGL','DOGE','XRP','SPY'];
for(const [i,t] of syms.entries()){await p.click('#ofO');await p.waitForTimeout(90);await p.fill('#ofT',t);await p.dispatchEvent('#ofT','input');
  const auto=await p.inputValue('#ofP');ok(+auto>0,`${t} price auto-filled (${auto})`);
  await p.fill('#ofP',String(100+i));await p.fill('#ofTP',String(i%3?5:''));await p.fill('#ofSL',i%4?'':'8');if(i%2)await p.uncheck('#ofW');await p.click('#ofS');await p.waitForTimeout(80)}
let pos=JSON.parse(await p.evaluate(()=>localStorage.getItem('wt_pos')));let own=Object.values(pos).filter(o=>o.own);
ok(own.length===20,'20 trades saved '+own.length);ok(own.filter(o=>o.t==='BTC').length===2,'btc-usd normalised to BTC');ok(own.some(o=>o.t==='AMZN'),'lower case -> AMZN');
ok(own[0].tp===null&&own[1].tp===5&&own[0].sl===8&&own[1].sl===null,'tp/sl saved');ok(own[0].wx===true&&own[1].wx===false,'WOLF exit checkbox saved');
const last=bodies[bodies.length-1];ok(last&&last.own&&last.own.length===20,'push server got all 20 trades: '+(last&&last.own&&last.own.length));
ok(last.own.every(o=>o.id.startsWith('own|')&&o.px>0),'ids and prices sent');ok(last.sub.endpoint==='https://push.example/test','own subscription sent');
const rows=await p.$$eval('#mtc [data-sold]',x=>x.length);ok(rows===20,'20 rows on screen '+rows);
// bad input
await p.click('#ofO');await p.fill('#ofT','');await p.click('#ofS');ok(dlg.includes('Write a symbol and your buy price.'),'empty symbol refused');
// reload keeps everything
await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(600);ok(await p.$$eval('#mtc [data-sold]',x=>x.length)===20,'kept after reload');
// remove 5
// review 1358 P0-2: removing asks first (preview, accepted by the dialog handler above) and offers Undo
for(let i=0;i<5;i++){await p.click('#mtc [data-sold]');await p.waitForTimeout(80);await p.click('#mtD');await p.waitForTimeout(80);await p.click('#unN');await p.waitForTimeout(80)}
pos=JSON.parse(await p.evaluate(()=>localStorage.getItem('wt_pos')));ok(Object.keys(pos).length===15,'5 removed');ok(bodies[bodies.length-1].own.length===15,'server told: 15 left');
// BUY alert opened -> question -> I bought (pid sent in pos)
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/?buy='+encodeURIComponent('PDD|4hb|2026-12-07 09:30'),{waitUntil:'networkidle'});await p.waitForTimeout(900);
// review v1.2 (16 Dec 2026): an old BUY link is past its entry window -> no BUY, only 'I already bought it earlier: log it'
ok(!!(await p.$('#abP')),'old BUY link: entry window closed, no BUY');if(await p.$('#abP')){await p.click('#abP');await p.waitForTimeout(500)}
ok(!!(await p.$('#mtY')),'question shown');ok(!!(await p.$('#mtDt')),'an earlier buy asks for the day');await p.fill('#mtDt','2026-12-07');await p.fill('#mtPx','100');await p.click('#mtY');await p.waitForTimeout(300);
ok(bodies[bodies.length-1].pos.includes('PDD|4hb|2026-12-07 09:30'),'bought trade id sent to server');ok(!p.url().includes('buy='),'link cleaned');
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/?buy='+encodeURIComponent('PDD|4hb|2026-12-07 09:30'),{waitUntil:'networkidle'});await p.waitForTimeout(700);ok(!(await p.$('#mtY')),'no second question for the same trade');
// "Not this time" saves nothing
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/?buy='+encodeURIComponent('SONY|4hb|2026-12-07 09:30'),{waitUntil:'networkidle'});await p.waitForTimeout(700);await p.click((await p.$('#abN'))?'#abN':'#mtN');
pos=JSON.parse(await p.evaluate(()=>localStorage.getItem('wt_pos')));ok(!pos['SONY|4hb|2026-12-07 09:30'],'not this time = not saved');
// money flow: buy with $200 at the alert, sell sheet shows the profit, result is kept
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/?buy='+encodeURIComponent('DXCM|4hb|2026-12-07 09:30'),{waitUntil:'networkidle'});await p.waitForTimeout(900);if(await p.$('#abP')){await p.click('#abP');await p.waitForTimeout(500)}
if(await p.$('#mtA')){if(await p.$('#mtDt')){await p.fill('#mtDt','2026-12-07');await p.fill('#mtPx',String(await p.evaluate(()=>__wt.plainOf('DXCM').px)))}await p.fill('#mtA','200');await p.click('#mtY');await p.waitForTimeout(300);
 pos=JSON.parse(await p.evaluate(()=>localStorage.getItem('wt_pos')));const o=pos['DXCM|4hb|2026-12-07 09:30'];ok(o&&o.amt===200&&o.px>0,'amount $200 and price saved');
 await p.evaluate(()=>{const P=JSON.parse(localStorage.getItem('wt_pos'));const o=P['DXCM|4hb|2026-12-07 09:30'];o.px=o.px/1.05;localStorage.setItem('wt_pos',JSON.stringify(P))});await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(900);
 const tx=await p.evaluate(()=>document.getElementById('mtc').innerText);ok(/DXCM[\s\S]{0,80}\+\$(9|10)\b/.test(tx)&&tx.includes('$200'),'row shows +$10 ($200 → $210): '+tx.slice(0,200).replace(/\n/g,' | '));
 await p.click('#mtc [data-sold="DXCM|4hb|2026-12-07 09:30"]');await p.waitForTimeout(200);const sh=await p.evaluate(()=>document.getElementById('sheet').innerText);ok(/\+\$(9|10)/.test(sh)&&sh.includes('Sell DXCM?')&&sh.includes('$200'),'sell sheet shows the profit');
 await p.click('#mtS');await p.waitForTimeout(300);const dn=JSON.parse(await p.evaluate(()=>localStorage.getItem('wt_done')));ok(dn.length===1&&Math.abs(dn[0].pnl-10)<1.5&&dn[0].t==='DXCM','result saved: '+JSON.stringify(dn[0]));
 ok((await p.evaluate(()=>{const m=document.getElementById('homeMore');if(m)m.open=true;return document.getElementById('rsc').innerText})).includes('This week'),'My result card shown');
 pos=JSON.parse(await p.evaluate(()=>localStorage.getItem('wt_pos')));ok(!pos['DXCM|4hb|2026-12-07 09:30'],'trade closed');ok(!bodies[bodies.length-1].pos.includes('DXCM|4hb|2026-12-07 09:30'),'server told it is closed');
}else ok(false,'amount field missing');
ok(errs.length===0,'no page errors '+errs.join(';'));
console.log(`app: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
