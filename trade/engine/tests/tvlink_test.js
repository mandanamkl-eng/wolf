// My TradingView (18 Dec 2026): Settings row, private link, TV markers on the WOLF chart, TV alerts in All alerts, watchlist import. No phone without TradingView sees any change.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const errs=[];
const p=await b.newPage({viewport:{width:390,height:900},serviceWorkers:'block'});p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await wolfReady(p,{elc:false});const S={linked:false,items:[],calls:[]};const now=WOLF_T0;
await p.route(/vps-ac631ce1\.vps\.ovh\.net\/tv\//,r=>{const u=new URL(r.request().url()),op=u.pathname.slice(4);S.calls.push(op+' '+(r.request().headers().authorization||''));
  const j=op==='alerts'?{ok:true,linked:S.linked,last:S.items.length?S.items[S.items.length-1].at:0,items:S.items}:op==='link'?(S.linked=true,{ok:true,secret:'s'.repeat(43)}):op==='unlink'?(S.linked=false,{ok:true}):{ok:true};
  r.fulfill({body:JSON.stringify(j),contentType:'application/json',headers:{'access-control-allow-origin':'*'}})});
await p.addInitScript(()=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');localStorage.setItem('wt_lvl','pro');
  localStorage.setItem('wt_dev',JSON.stringify({t:'devkey-1234567890-abcdefghij',role:'user',name:'T',ok:Date.now()}))});
await p.route(/vps-ac631ce1\.vps\.ovh\.net\/data\/trade\//,r=>{const f=process.env.WOLF_TEST_DATA+'/trade/data/'+new URL(r.request().url()).pathname.slice(12);return fs.existsSync(f)?r.fulfill({body:fs.readFileSync(f),contentType:'application/json',headers:{'access-control-allow-origin':'*'}}):r.fulfill({status:404,body:'{}'})});   // a phone with a key reads its data from the WOLF server
const go=async()=>{await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1500)};
await go();
// 1. not connected: chart has no TV marks, no /tv/alerts polling
ok(!S.calls.some(c=>c.startsWith('alerts')),'no polling before connecting');
await p.evaluate(()=>wolfChart('NVDA'));await p.waitForTimeout(1500);
ok(await p.evaluate(()=>document.querySelectorAll('[data-tvm]').length===0),'no TV marks without TradingView');
await p.evaluate(()=>{const f=document.getElementById('wcFS');if(f)f.remove();document.documentElement.style.overflow='';document.body.style.overflow=''});
// 2. Settings row opens the sheet; make link
await p.evaluate(()=>setSheet());await p.waitForTimeout(200);
ok(await p.evaluate(()=>!!document.querySelector('[data-st="tvc"]')),'Settings has My TradingView');
await p.click('[data-st="tvc"]');await p.waitForTimeout(300);
ok(await p.evaluate(()=>/Connect TradingView/.test(document.getElementById('sheet').textContent)),'sheet offers a private link');
await p.click('#tvGo');await p.waitForTimeout(500);
const tx=await p.evaluate(()=>document.getElementById('sheet').textContent);
ok(tx.includes('https://vps-ac631ce1.vps.ovh.net/tv/hook/'+'s'.repeat(43)),'link shown');ok(tx.includes('{{ticker}}')&&tx.includes('{{close}}'),'message template shown');
ok(await p.evaluate(()=>/Webhook URL/.test(document.getElementById('sheet').textContent)&&!!document.getElementById('tvCL')),'3-step guide + copy again');
ok(S.calls.some(c=>c==='link Bearer devkey-1234567890-abcdefghij'),'link made with this phone key');
await p.screenshot({path:process.env.SHOT_DIR?process.env.SHOT_DIR+'/tv-link.png':'/tmp/tv-link.png'});
// 3. watchlist import (paste)
await p.evaluate(()=>{document.querySelector('#tvW details').open=true});
await p.fill('#tvP','###Tech,NASDAQ:AAPL,NASDAQ:NVDA,BINANCE:BTCUSDT,NYSE:ZZZZQ');await p.click('#tvPA');await p.waitForTimeout(300);
const fav=await p.evaluate(()=>WT_TV.fav());ok(['AAPL','NVDA','BTC'].every(k=>fav.includes(k)),'watchlist added AAPL, NVDA, BTC: '+fav);
ok(await p.evaluate(()=>/ZZZZQ/.test(document.getElementById('tvWR').textContent)),'unknown symbol reported');
ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('wt_fav')).includes('NVDA')),'watchlist saved');
await p.screenshot({path:process.env.SHOT_DIR?process.env.SHOT_DIR+'/tv-watchlist.png':'/tmp/tv-watchlist.png'});
await p.evaluate(()=>document.getElementById('sheet').remove());
// 4. alerts arrive -> markers + inbox
S.items=[{id:'a1',at:now-60000,sym:'NASDAQ:NVDA',px:181.2,side:'buy',text:'my RSI buy'},{id:'a2',at:now-30000,sym:'NVDA',px:182,side:'sell',text:'take profit <b>x</b>'},{id:'a3',at:now-20000,sym:'BINANCE:BTCUSDT',px:97000,side:'',text:'BTC line'}];
await go();
ok(S.calls.some(c=>c.startsWith('alerts')),'polls alerts once connected');
await p.evaluate(()=>wolfChart('NVDA'));await p.waitForTimeout(1500);
const mk=await p.evaluate(()=>({n:document.querySelectorAll('#wcFS [data-tvm]').length,tip:[...document.querySelectorAll('#wcFS [data-tvm] title')].map(x=>x.textContent).join('|'),bad:[...document.querySelectorAll('#wcFS [data-tvm] *')].some(n=>[...n.attributes].some(a=>/NaN|undefined/.test(a.value)))}));
ok(mk.n===2,'2 TV marks on NVDA chart: '+mk.n);ok(/my RSI buy/.test(mk.tip),'mark tooltip has the alert text');ok(!mk.bad,'marks have no NaN');
ok(await p.evaluate(()=>!document.querySelector('#wcFS [data-tvm] b')),'alert text is escaped');
await p.screenshot({path:process.env.SHOT_DIR?process.env.SHOT_DIR+'/tv-chart.png':'/tmp/tv-chart.png'});
await p.evaluate(()=>{const f=document.getElementById('wcFS');if(f)f.remove()});
await p.evaluate(()=>document.getElementById('inbox').click());await p.waitForTimeout(800);
const ib=await p.evaluate(()=>document.getElementById('sheet')&&document.getElementById('sheet').textContent||'');
ok(/TradingView · NVDA/.test(ib)&&/TradingView · BTC/.test(ib),'TV alerts in All alerts');
ok(await p.evaluate(()=>{const n=document.getElementById('inboxN');return !n||n.style.display==='none'||!/\d/.test(n.textContent)||+n.textContent<99}),'inbox badge not flooded');
ok(errs.length===0,'no page errors: '+errs.join(' | '));
console.log(`tvlink: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
