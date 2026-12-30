// Scorecard rows 11 and 12: every price says live or delayed with its source, and a new signal reaches the open app within 10 seconds (asked for with a tiny HEAD request).
process.env.WOLF_ML='1';   // the real one-section layout
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');const DR=process.env.WOLF_TEST_DATA||path.join(__dirname,'fixture');
let P=0,F=0;const ok=(c,m,x)=>{if(c)P++;else{F++;console.log('FAIL',m,x===undefined?'':JSON.stringify(x))}};const SH=process.env.SHOTS;
const rd=f=>JSON.parse(fs.readFileSync(path.join(DR,'trade/data',f),'utf8'));
(async()=>{const b=await chromium.launch();
for(const [lv,w,look] of [['beg',390,'dark'],['pro',390,'light'],['beg',320,'light'],['pro',320,'dark']]){const N=`${lv} ${w} ${look}: `,c=await b.newContext({viewport:{width:w,height:844},serviceWorkers:'block',hasTouch:true,isMobile:true,deviceScaleFactor:2});
  await c.clock.install({time:Date.parse('2026-12-17T20:45:00Z')});
  await c.addInitScript(([lv,look])=>{if(!localStorage.getItem('wt_lvl')){localStorage.setItem('wt_dev',JSON.stringify({t:'test',id:'test',name:'Test',role:'user',ok:Date.now()}));localStorage.setItem('wt_lvl',lv);localStorage.setItem('wt_look',look);localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1');localStorage.setItem('wt_fav','["NVDA","BTC","MU"]')}},[lv,look]);
  // the WOLF server: data with a change time; the file of the start has no buy state for GD
  const full=rd('elc.json'),old=JSON.parse(JSON.stringify(full));old.at='2026-12-17T20:30:00Z';for(const s of Object.values(old.items.GD.sig))s.state='wait';
  let elc=old,mod='Thu, 17 Dec 2026 20:30:05 GMT';const q={head:0,get:0};
  const p=await c.newPage(),err=[];p.on('pageerror',e=>/localStorage/.test(e.message)||err.push(e.message));
  await p.route(/vps-ac631ce1.*\/data\//,r=>{const u=new URL(r.request().url()),f=u.pathname.split('/').slice(3).join('/'),t=u.pathname.split('/')[2],H={'access-control-allow-origin':'*','access-control-allow-headers':'Authorization, Content-Type','access-control-allow-methods':'GET, HEAD','last-modified':mod};
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:H});const fp=path.join(DR,t==='trade'?'trade/data':t==='root'?'data':'wide',f);if(!fs.existsSync(fp))return r.fulfill({status:404,headers:H});
    const m=r.request().method();if(f==='elc.json')q[m==='HEAD'?'head':'get']++;if(m==='HEAD')return r.fulfill({status:200,headers:H,body:''});
    if(f==='elc.json')return r.fulfill({headers:H,contentType:'application/json',body:JSON.stringify(elc)});
    if(f==='px.json'){const x=rd('px.json');x.at='2026-12-17T20:43:00Z';return r.fulfill({headers:H,contentType:'application/json',body:JSON.stringify(x)})}
    r.fulfill({headers:H,contentType:'application/json',body:fs.readFileSync(fp)})});
  const run=async ms=>{for(let i=0;i<ms;i+=1000){await p.clock.runFor(1000);await p.waitForTimeout(60)}};
  const go=async h=>{await p.goto('about:blank');await p.goto('https://mandanamkl-eng.github.io/wolf/trade/'+h,{waitUntil:'networkidle'});await run(3000)};
  const unlock=()=>p.waitForFunction(()=>![...document.querySelectorAll('body *')].some(e=>e.children.length<3&&/^Checking access/.test(e.textContent)&&e.getClientRects().length),null,{timeout:15000}).catch(()=>{});const feed=()=>p.$$eval('[data-feed]',a=>a.filter(e=>e.getClientRects().length).map(e=>e.dataset.feed+' '+e.innerText.trim()));
  const tick=(t,src,ago)=>p.evaluate(([t,src,ago])=>{PXT[t]={ts:Date.now()-ago,as:Date.now()-ago,src,rx:Date.now()}},[t,src,ago]);
  // row 11
  await go('#MU');await unlock();await run(1000);let f=await feed();ok(f.length&&f.every(x=>/^MU delayed \d+ min$/.test(x)),N+'the 5-minute file is called delayed',f);
  await tick('MU','yh',3000);await run(2000);f=await feed();ok(f.length&&f.every(x=>x==='MU live'),N+'a streamed price is live',f);if(SH)await p.screenshot({path:`${SH}/fd-${lv}-${w}-sym.png`});
  await tick('MU','sv',240000);await run(2000);f=await feed();ok(f.length&&f.every(x=>/^MU delayed 4 min$/.test(x)),N+'the same price 4 minutes later is delayed',f);
  await go('');await p.evaluate(()=>[...document.querySelectorAll('#nav button')].find(x=>/Watchlist/.test(x.textContent)).click());await tick('NVDA','yh',2000);await tick('BTC','bn',500);await run(3000);f=await feed();
  ok(f.length===3&&f.includes('NVDA live')&&f.includes('BTC live')&&/^MU delayed/.test(f.find(x=>/^MU/.test(x))||''),N+'every row of the Watchlist',f);if(SH)await p.screenshot({path:`${SH}/fd-${lv}-${w}-list.png`});
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.srow')].every(r=>{const k=[...r.children].map(x=>x.getBoundingClientRect()).filter(x=>x.width);return k.every((a,i)=>k.every((b,j)=>j<=i||a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1))&&[...r.querySelectorAll('.fd')].every(e=>e.getBoundingClientRect().right<=e.closest('.srow>span').getBoundingClientRect().right+1)})),N+'nothing overlaps in the rows');
  ok(await p.evaluate(()=>WFEED.line([])==='' ),N+'an empty table has no line');
  // Mandana, 30 Dec 2026: no source name beside a price, closed parts of the page included; the sources stand once under Settings
  const NM=/Alpaca|(·|\(|from) ?(Binance|Yahoo)\b(?! Finance)/;   // a headline may name them, and Yahoo Finance is the publisher of news
  for(const h of ['#MU','#BTC','#SPY']){await go(h);await run(1500);const tx=await p.evaluate(()=>document.querySelector('#view').textContent);ok(tx.length>300&&!NM.test(tx),N+h+': no name of a price source',(tx.match(NM)||[])[0])}
  ok(await p.evaluate(()=>{wtAcct.privacy();const b=[...document.querySelectorAll('body *')].find(e=>/^Live prices:/.test(e.textContent)&&e.children.length===1);const s=b?b.textContent:'';const c=document.querySelector('#pvOk');if(c)c.click();return /Alpaca/.test(s)&&/Yahoo/.test(s)&&/Binance/.test(s)}),N+'the sources stand once, in Settings');
  // row 12
  await go('');await p.evaluate(()=>[...document.querySelectorAll('#nav button')].find(x=>/Trade/.test(x.textContent)).click());await run(2000);const has=()=>p.evaluate(()=>{const s=document.querySelector('#view').innerText;return /\bGD\b/.test(s)});const st=()=>p.evaluate(()=>window.__wt.D.items.GD.sig['4hb'].state);
  if(lv==='pro'){const l=await p.textContent('[data-feedl]').catch(()=>'');ok(/^Prices: delayed up to \d+ min$/.test(l),N+'the table on Home says it in one line',l)}
  ok(await st()==='wait',N+'start: no signal');await run(20000);const g0=q.get,h0=q.head;await run(16000);ok(q.get===g0&&q.head>=h0+1,N+'while nothing changes only the change time is asked, the file is not read',[q,g0,h0]);
  const shown=await has();elc=full;elc.at='2026-12-17T20:45:20Z';mod='Thu, 17 Dec 2026 20:45:25 GMT';let s=0;while(s<30&&await st()!=='buy'){await run(1000);s++}ok(s<=10,N+'the new signal is in the app after '+s+' s');
  const seen=()=>p.evaluate(()=>!!document.querySelector('#sgNew')||/\bGD\b/.test(document.querySelector('#view').innerText));if(lv==='pro'){let k=0;while(k<3&&!await seen()){await run(1000);k++}ok(await seen()&&s+k<=10,N+'and on the screen after '+(s+k)+' s',shown)}
  // on a symbol page the page stays as it is, a bar says so
  elc=JSON.parse(JSON.stringify(old));await go('#NVDA');await run(9000);elc=full;elc.at='2026-12-17T20:46:20Z';mod='Thu, 17 Dec 2026 20:47:25 GMT';s=0;while(s<30&&!await p.$('#sgNew')){await run(1000);s++}ok(s<=10,N+'on another page a bar says it after '+s+' s');
  if(await p.$('#sgNew')){if(SH)await p.screenshot({path:`${SH}/fd-${lv}-${w}-bar.png`});const bx=await p.locator('#sgNew').boundingBox(),nv=await p.locator('#nav').boundingBox();ok(bx.height>=44&&bx.y+bx.height<=nv.y&&bx.x>=0&&bx.x+bx.width<=w,N+'the bar is 44 px and above the menu',[bx,nv]);await p.tap('#sgNew');await run(1000);ok(!await p.$('#sgNew')&&/#?/.test(p.url())&&await p.evaluate(()=>/NVDA/.test(document.querySelector('#view').innerText)),N+'one tap shows the page fresh')}
  ok(!err.length,N+'no page error',err);await c.close()}
console.log(`feed live: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
