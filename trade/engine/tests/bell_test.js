// "My alerts" sheet: levels, every SELL, quiet, off; settings are saved and sent to the push server
const {chromium}=require('playwright');const fs=require('fs');const vm=require('vm');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8'),SW=fs.readFileSync(process.argv[3]||WOLF_SW,'utf8');const b=await chromium.launch();const errs=[];const bodies=[];let unsub=0;
const p=await b.newPage({viewport:{width:390,height:1100},serviceWorkers:'block'});
p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept());
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.route(/wolf-push.*\/sub$/,r=>{bodies.push(JSON.parse(r.request().postData()));r.fulfill({body:'{"ok":true}',contentType:'application/json'})});
await p.route(/wolf-push.*\/unsub$/,r=>{unsub++;r.fulfill({body:'{"ok":true}',contentType:'application/json'})});
await p.addInitScript(()=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');if(!sessionStorage.getItem('s')){sessionStorage.setItem('s','1');localStorage.setItem('wt_push','1')}
  const sub={endpoint:'https://push.example/bell',toJSON(){return {endpoint:this.endpoint,keys:{p256dh:'p',auth:'a'}}},unsubscribe:async()=>true};
  Object.defineProperty(navigator,'serviceWorker',{value:{ready:Promise.resolve({pushManager:{getSubscription:async()=>sub},showNotification(){}}),register(){return Promise.resolve()},addEventListener(){}},configurable:true});window.PushManager=function(){};
  try{Object.defineProperty(Notification,'permission',{get:()=>'granted',configurable:true})}catch(e){}});   // a phone that allowed alerts: headless Chromium always answers "denied", and the app then (rightly) switches the bell off

await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1500);
const last=()=>bodies[bodies.length-1];const np3=()=>{const n=(last()||{}).np||{};return JSON.stringify({lv:n.lv,allsell:n.allsell,quiet:n.quiet})};   // the three switches of this sheet (the server also gets priv / qh, tested elsewhere)
ok(bodies.length>0,'the phone registers its alert settings on open');
ok(np3()==='{"lv":["S","A","P"],"allsell":false,"quiet":false}','default: everything on, SELL only mine, sound on '+np3());
await p.click('#bell');await p.waitForTimeout(300);ok(await p.$('#sheet [data-np=S]')!==null,'bell opens My alerts');ok(/set by your phone/.test(await p.textContent('#sheet')),'ringtone note');
await p.click('#sheet [data-np=A]');await p.waitForTimeout(300);await p.click('#sheet [data-np=P]');await p.waitForTimeout(300);
ok(JSON.stringify(last().np.lv)==='["S"]','Advanced + Pro off -> only Simple sent to server');ok(/OFF/.test(await p.textContent('#sheet [data-np=A]'))&&/ON/.test(await p.textContent('#sheet [data-np=S]')),'switches show state');
await p.click('#sheet [data-np=allsell]');await p.waitForTimeout(300);await p.click('#sheet [data-np=quiet]');await p.waitForTimeout(300);ok(last().np.allsell===true&&last().np.quiet===true,'every SELL + quiet sent');
await p.click('#npOk');await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(1200);ok(np3()==='{"lv":["S"],"allsell":true,"quiet":true}','kept after restart '+np3());
await p.click('#bell');await p.waitForTimeout(300);await p.click('#sheet [data-np=A]');await p.waitForTimeout(300);ok(JSON.stringify(last().np.lv.slice().sort())==='["A","S"]','back on');
// 28 Dec 2026: "I bought" on a model card reaches the server too (before, its SELL alert never rang)
await p.click('#npOk');await p.evaluate(()=>{const d=document.createElement('div');d.id='mdl';d.innerHTML='<button data-mib="etfr|XLP|d1">x</button>';const o=document.getElementById('mdl');if(o)o.replaceWith(d);else document.body.append(d);window.__wtBind=typeof mdlBind==='function';mdlBind();d.firstChild.click()});await p.waitForTimeout(500);
ok((last().pos||[]).includes('etfr|XLP|d1'),'a model trade marked "I bought" is on the server list '+JSON.stringify(last().pos));await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(1200);ok((last().pos||[]).includes('etfr|XLP|d1'),'also after a restart');await p.click('#bell');await p.waitForTimeout(300);
await p.click('#npOff');await p.waitForTimeout(600);ok(unsub===1&&await p.evaluate(()=>localStorage.getItem('wt_push'))===null,'turn off: unsubscribed');
// service worker passes "silent" to the phone
const run=async(data)=>{const L={},shown=[];const sb={self:{addEventListener:(n,f)=>L[n]=f,registration:{showNotification:(t,o)=>{shown.push(o)}},skipWaiting(){},clients:{claim(){}}},URL,Response,JSON,Date,Promise,console,caches:{open:async()=>({match:async k=>k==='dev'?new Response('{"t":"x"}'):undefined,put:async()=>{}})},clients:{},AbortController,setTimeout,clearTimeout,Intl,Array,Response,fetch:async()=>new Response('{"ok":true,"id":"test"}',{status:200})};   /* since 19 Dec a push is shown in full only after the server confirms this phone */
  vm.createContext(sb);vm.runInContext(SW,sb);let pr;L.push({data:{json:()=>data},waitUntil(x){pr=x}});await pr;return shown[0]||{}};
ok((await run({title:'t',body:'b',silent:true})).silent===true,'quiet alert -> silent');ok((await run({title:'t',body:'b'})).silent===false,'normal alert -> with sound');
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`bell: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
