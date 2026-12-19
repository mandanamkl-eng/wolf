// Tapping an alert: works when the app opens on the link, when it was already open (message), and when iOS only brings the app forward (pending link)
const {chromium}=require('playwright');const fs=require('fs');const vm=require('vm');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8'),SW=fs.readFileSync(process.argv[3]||WOLF_SW,'utf8');const b=await chromium.launch();const errs=[];
const M={open:{ZZT:{kind:'stocks',sig_d:WOLF_SIG_D,px:100,stop:85}},closed:[],wk:{},intense:{open:null},start:WOLF_SIG_D,mkt:{ok:true}};const PID='ZZT|m4|'+WOLF_SIG_D,URLB='https://mandanamkl-eng.github.io/wolf/trade/?buy='+encodeURIComponent(PID)+'#ZZT';
// the buy question opens only for a signal that is valid now, so every page runs on the fixed clock WOLF_T0 with fresh prices (see _offline.js)
// all times handed to the app (pending-link stamps) are read from the page clock, never from this machine's clock
const now=p=>p.evaluate(()=>Date.now());
const open=async(url,ls,ctx)=>{const p=ctx?await ctx.newPage():await b.newPage({viewport:{width:390,height:1000},serviceWorkers:'block'});p.on('pageerror',e=>errs.push(e.message));
  await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await wolfReady(p,{m4:M,px:{ZZT:100}});
  await p.addInitScript(ls=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');for(const k in ls)localStorage.setItem(k,ls[k])},ls||{});
  await p.goto('https://mandanamkl-eng.github.io/wolf/trade/'+(url||''),{waitUntil:'networkidle'});await p.waitForTimeout(2500);return p};
const pend=(p,u,ts)=>p.evaluate(async([u,ts])=>{const c=await caches.open('wt-pend');await c.put('pend',new Response(JSON.stringify({u,ts})))},[u,ts]);
const has=p=>p.evaluate(async()=>!!(await (await caches.open('wt-pend')).match('pend')));
// 1 app already open, iOS only brings it forward: the pending link opens the question
let p=await open('');ok(await p.$('#sheet')===null,'app open, nothing asked');await pend(p,URLB,await now(p));await p.evaluate(()=>__wt.deepPend());await p.waitForTimeout(600);
ok(await p.$('#sheet #mtY')!==null,'pending link -> buy question');ok(!(await has(p)),'pending link used once');
await p.click('#mtN');await p.evaluate(()=>__wt.deepPend());await p.waitForTimeout(400);ok(await p.$('#sheet')===null,'not asked twice');
// 2 message from the service worker + same pending entry: one question only
const ts=await now(p)+5;await pend(p,URLB,ts);await p.evaluate(([u,ts])=>{__wt.deepOpen(u,ts);__wt.deepPend()},[URLB,ts]);await p.waitForTimeout(600);ok((await p.$$('#sheet')).length===1,'message + pending = one question');await p.click('#mtN');
// 3 coming back to the app (visibility) picks up the link
await pend(p,URLB,await now(p)+10);await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.waitForTimeout(900);ok(await p.$('#sheet #mtY')!==null,'returning to the app -> question');await p.click('#mtN');
// 4 old link (>15 min) ignored
await pend(p,URLB,await now(p)-16*60*1000);await p.evaluate(()=>__wt.deepPend());await p.waitForTimeout(400);ok(await p.$('#sheet')===null,'old tap ignored');await p.close();
// 5 app opened on the link AND a pending entry: one question, typed amount not lost
const cx=await b.newContext({viewport:{width:390,height:1000},serviceWorkers:'block'});   // one phone: the pending entry and the opened link share the same storage
p=await open('',null,cx);await pend(p,URLB,await now(p));await p.close();
p=await open('?buy='+encodeURIComponent(PID),null,cx);ok(await p.$('#sheet #mtY')!==null,'opened on the link -> question');await p.fill('#mtA','777');await p.evaluate(()=>__wt.deepPend());await p.waitForTimeout(500);ok(await p.inputValue('#mtA')==='777','typed amount kept');ok((await p.$$('#sheet')).length===1,'link + pending entry = one question');await p.close();await cx.close();
// 6 SELL link for a trade this phone holds
const pos={};pos[PID]={px:100,amt:200,ts:1};p=await open('',{wt_pos:JSON.stringify(pos)});await pend(p,'https://mandanamkl-eng.github.io/wolf/trade/?sell='+encodeURIComponent(PID),await now(p));await p.evaluate(()=>__wt.deepPend());await p.waitForSelector('#sheet #mtS',{timeout:9000}).catch(()=>0);ok(await p.$('#sheet #mtS')!==null,'pending SELL -> sell question');await p.close();
// 7 the service worker itself: stores the link, messages an open window and focuses it; opens a window when none
const run=async(wins)=>{const L={},store={},out={opened:null,msgs:[],focus:0};const sb={self:{addEventListener:(n,f)=>L[n]=f,registration:{showNotification(){}},skipWaiting(){},clients:{claim(){}}},URL,Response,JSON,Date,Promise,console,
   caches:{open:async n=>({put:async(k,r)=>{store[n+'/'+k]=await r.text()},addAll:async()=>{},match:async()=>null}),keys:async()=>[],delete:async()=>true,match:async()=>null},
   clients:{matchAll:async()=>wins.map(u=>({url:u,postMessage:m=>out.msgs.push(m),focus:async()=>{out.focus++}})),openWindow:async u=>{out.opened=u}},fetch:async()=>new Response('')};
  vm.createContext(sb);vm.runInContext(SW,sb);let pr;L.notificationclick({notification:{close(){},data:URLB},waitUntil:x=>pr=x});await pr;return {out,store}};
let r=await run(['https://mandanamkl-eng.github.io/wolf/trade/']);ok(r.out.msgs.length===1&&r.out.msgs[0].wolfOpen===URLB&&r.out.focus===1&&r.out.opened===null,'app open: message + focus, no second window');ok(JSON.parse(r.store['wt-pend/pend']).u===URLB,'link stored');
r=await run([]);ok(r.out.opened===URLB,'app closed: opens on the link');ok(JSON.parse(r.store['wt-pend/pend']).u===URLB,'link stored too');
r=await run(['https://mandanamkl-eng.github.io/other/']);ok(r.out.opened===URLB&&r.out.msgs.length===0,'other site window ignored');
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`alert tap: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
