// eToro one-tap test: the real page with a simulated eToro behind the worker URL.
// Covers connect (bad + good keys), Buy on eToro with the WOLF stop, waiting orders, rejects, Sell on eToro with the real price,
// a position already closed by the stop, kroner users, the REAL-money confirm, and 100 random round trips.
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');
const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:1400},serviceWorkers:'block'});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));const dlg=[];let dlgAnswer=true;p.on('dialog',d=>{dlg.push(d.message());dlgAnswer?d.accept():d.dismiss()});
// ---- simulated eToro
const SIM={ids:{PRU:1001,CRBG:1002,BTC:100000,QQQ:3000,'BRK.B':1003,NVDA:1004,ETH:100001,KO:1005},px:{1001:117.6,1002:34.1,100000:91000,3000:520,1003:480,1004:180,100001:3100,1005:70},
  orders:{},pos:{},closes:{},next:500,mode:'fill',seen:[],keyOK:'GOODAPI',calls:0};
const pushBodies=[];
await p.route(/wolf-push.*\/sub$/,r=>{pushBodies.push(r.request().postData());r.fulfill({body:'{"ok":true}',contentType:'application/json'})});
await p.route(/wolf-push.*\/etoro$/,async r=>{const q=r.request(),h=q.headers(),bd=JSON.parse(q.postData()),a=bd.args||{};SIM.calls++;SIM.seen.push({op:bd.op,env:bd.env,args:a,api:h['x-etoro-api'],usr:h['x-etoro-user']});
  const send=(status,data)=>r.fulfill({contentType:'application/json',body:JSON.stringify({ok:status<300,status,data})});
  if(h['x-etoro-api']!==SIM.keyOK)return send(401,{title:'Unauthorized'});
  if(SIM.mode==='429')return send(429,{});
  if(SIM.mode==='down')return r.fulfill({status:502,contentType:'application/json',body:JSON.stringify({ok:false,status:0,error:'network'})});
  switch(bd.op){
    case 'find':{const id=SIM.ids[a.symbol];return send(200,{results:id?[{instrumentId:id,symbol:a.symbol,type:'Stocks'}]:[]})}
    case 'search':{const s=String(a.query).toUpperCase().replace(/[^A-Z0-9]/g,'');const k=Object.keys(SIM.ids).find(x=>x.replace(/[^A-Z0-9]/g,'')===s);return send(200,{results:k?[{instrumentId:SIM.ids[k],symbol:k}]:[]})}
    case 'buy':{if(SIM.mode==='reject')return send(400,{title:'Bad Request',detail:'Insufficient funds'});const oid=++SIM.next;
      SIM.orders[oid]={a,state:SIM.mode==='queue'?11:SIM.mode==='lateReject'?2:3,env:bd.env};return send(200,{token:'t',orderId:oid,referenceId:a.rid})}
    case 'order':{const o=SIM.orders[a.orderId];if(!o)return send(404,{});
      if(o.state===2&&SIM.mode==='lateReject')return send(200,{orderId:+a.orderId,status:{id:4,name:'Rejected',errorCode:7,errorMessage:'Market closed for this instrument'}});
      if(o.state===3&&!o.pid){o.pid=++SIM.next;const px=SIM.px[o.a.instrumentId];o.units=+(o.a.amount/px).toFixed(6);SIM.pos[o.pid]={positionID:o.pid,instrumentID:o.a.instrumentId,units:o.units,openRate:px,stopLossRate:o.a.stopLossRate||0}}
      if(o.state===3)return send(200,{orderId:+a.orderId,status:{id:3,name:'Filled',errorCode:0},positionExecutions:[{positionId:o.pid,state:'open',remainingUnits:o.units,stopLossRate:o.a.stopLossRate||0,openingData:{avgPrice:SIM.px[o.a.instrumentId],units:o.units}}]});
      return send(200,{orderId:+a.orderId,status:{id:11,name:'WaitingForMarket',errorCode:0},positionExecutions:[]})}
    case 'close':{const ps=SIM.pos[a.positionId];if(!ps)return send(404,{title:'Not Found',detail:'Position not found'});const coid=++SIM.next;SIM.closes[coid]={ps,rate:SIM.px[ps.instrumentID]*(SIM.sellMul||1.02)};delete SIM.pos[a.positionId];
      return send(200,{orderForClose:{positionID:ps.positionID,instrumentID:ps.instrumentID,orderID:coid,statusID:1},token:'t'})}
    case 'closeinfo':{const c=SIM.closes[a.orderId];if(!c)return send(404,{});return send(200,{orderID:+a.orderId,statusID:3,proceeds:c.ps.units*c.rate,positions:[{positionID:c.ps.positionID,rate:c.rate,units:c.ps.units,amount:c.ps.units*c.rate}]})}
    case 'portfolio':return send(200,{clientPortfolio:{positions:Object.values(SIM.pos),credit:10000,orders:[]}});
  }return send(400,{})});
await p.addInitScript(()=>{if(sessionStorage.getItem('seeded'))return;sessionStorage.setItem('seeded','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');localStorage.setItem('wt_push','1');localStorage.setItem('wt_mtx','1');   // the broker card lives in the folder "My own trades & broker": open, as after the user's first tap
  
  const sub={endpoint:'https://push.example/et',toJSON(){return {endpoint:this.endpoint,keys:{p256dh:'p',auth:'a'}}}};
  Object.defineProperty(navigator,'serviceWorker',{value:{ready:Promise.resolve({pushManager:{getSubscription:async()=>sub},showNotification(){}}),register(){return Promise.resolve()}},configurable:true});window.PushManager=function(){}});
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
// two WOLF Swing picks that are valid right now (fixed clock inside the entry window, fresh prices: see wolfReady in _offline.js);
// the app refuses a new BUY for anything else, so live data from a snapshot can never be used here
await wolfReady(p,{m4:{open:{PRU:{kind:'stocks',sig_d:WOLF_SIG_D,px:117.6,stop:100},NVDA:{kind:'stocks',sig_d:WOLF_SIG_D,px:180,stop:153},CRBG:{kind:'stocks',sig_d:WOLF_SIG_D,px:34.1,stop:29},KO:{kind:'stocks',sig_d:WOLF_SIG_D,px:70,stop:59.5},
  ZZZZ:{kind:'stocks',sig_d:WOLF_SIG_D,px:10,stop:8.5},'BRK-B':{kind:'stocks',sig_d:WOLF_SIG_D,px:480,stop:408},QQQ:{kind:'stocks',sig_d:WOLF_SIG_D,px:520,stop:442}},closed:[],wk:{},intense:{open:null},start:WOLF_SIG_D,mkt:{ok:true}},px:{PRU:117.6,NVDA:180,CRBG:34.1,QQQ:520,KO:70,ZZZZ:10,'BRK-B':480}});
const URL0='https://mandanamkl-eng.github.io/wolf/trade/';
await p.goto(URL0,{waitUntil:'networkidle'});await p.waitForTimeout(1200);
const LS=k=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),k);
const M4=await p.evaluate(()=>__wt.M4);const m4s=Object.entries(M4.open||{});ok(m4s.length>=2,'WOLF Swing picks loaded');const mp=t=>t+'|m4|'+WOLF_SIG_D;   // id of a pick the app accepts now (the app refuses to send an order for anything else);
const [T1,P1]=m4s[0];const PID1=T1+'|m4|'+P1.sig_d;
// 1 not connected: no eToro button, connect card visible
await p.goto(URL0+'?buy='+encodeURIComponent(PID1),{waitUntil:'networkidle'});await p.waitForTimeout(1200);
ok(await p.$('#sheet #mtY')!==null,'buy question opens');ok(await p.$('#etB')===null,'no eToro button before connecting');
await p.click('#mtN');ok(await p.$('#etO')!==null,'connect card on home');
// 2 connect: wrong key refused, right key saved
await p.click('#etO');await p.waitForTimeout(200);ok(await p.$('#sheet [data-br=etoro]')!==null&&await p.$('#sheet [data-br=""]')!==null&&(await p.$$('#sheet [data-br]')).length>=3,'broker list: brokers + by hand');ok(await p.$('#brKeys')!==null,'eToro one-tap offered in Simple too');await p.click('#brX');await p.evaluate(()=>__wt.etSetup());await p.waitForTimeout(200);await p.fill('#etA','WRONG');await p.fill('#etU','USER1');await p.click('#etS');await p.waitForTimeout(700);
ok(/did not accept/.test(await p.textContent('#etM')),'wrong keys refused');ok(await LS('wt_etoro')===null,'wrong keys not saved');
await p.click('#etR');await p.waitForTimeout(100);ok(/First do one Buy/.test(await p.textContent('#etM')),'Real money locked before a Demo round trip');
await p.fill('#etA','GOODAPI');await p.click('#etS');await p.waitForTimeout(1500);
let K=await LS('wt_etoro');ok(K&&K.api==='GOODAPI'&&K.usr==='USER1'&&K.env==='demo','keys saved, demo by default');
ok(/eToro connected/.test(await p.textContent('#etc')),'card says connected');await p.click('#etO');await p.waitForTimeout(200);ok(await p.$('#sheet #etA')!==null,'connected: gear opens settings directly');await p.evaluate(()=>document.getElementById('sheet').remove());
// 3 Buy on eToro with the WOLF stop
SIM.seen=[];await p.goto(URL0+'?buy='+encodeURIComponent(PID1),{waitUntil:'networkidle'});await p.waitForTimeout(1200);
ok(await p.$('#etB')!==null,'eToro button shown');await p.fill('#mtA','250');await p.dispatchEvent('#mtA','input');
ok((await p.textContent('#etB')).includes('$250'),'button shows amount');
await p.click('#etB');await p.waitForTimeout(3500);
const buy=SIM.seen.find(x=>x.op==='buy');ok(buy&&buy.env==='demo'&&buy.args.instrumentId===SIM.ids[T1.replace('-','.')]||(buy&&!SIM.ids[T1]),'order sent for '+T1+' '+JSON.stringify(buy&&buy.args));
ok(buy&&+buy.args.amount===250,'amount $250');ok(buy&&Math.abs(buy.args.stopLossRate-P1.stop)<1e-6,'WOLF stop sent '+(buy&&buy.args.stopLossRate)+' vs '+P1.stop);
let POS=await LS('wt_pos');const o1=POS[PID1];
if(SIM.ids[T1.replace('-','.')]){ok(o1&&o1.et&&o1.et.positionId&&o1.amt===250&&Math.abs(o1.px-SIM.px[SIM.ids[T1]])<1e-9,'position saved with the real fill price '+JSON.stringify(o1))}
else{ok(!o1,'unknown symbol: nothing saved')}
// make sure PRU-like test uses a known symbol: add the live pick to the simulator if missing and redo
if(!SIM.ids[T1.replace('-','.')]){SIM.ids[T1.replace('-','.')]=2001;SIM.px[2001]=P1.px;await p.evaluate(()=>{localStorage.removeItem('wt_eti')});await p.goto(URL0+'?buy='+encodeURIComponent(PID1),{waitUntil:'networkidle'});await p.waitForTimeout(1200);await p.fill('#mtA','250');await p.click('#etB');await p.waitForTimeout(3500);POS=await LS('wt_pos')}
ok(POS[PID1]&&POS[PID1].et&&POS[PID1].et.positionId,'bought on eToro');
ok(!pushBodies.some(x=>x.includes('GOODAPI')||x.includes('USER1')),'keys never sent to the push server');
// 4 Sell on eToro: real price, result saved
SIM.sellMul=1.05;await p.goto(URL0+'?sell='+encodeURIComponent(PID1),{waitUntil:'networkidle'});await p.waitForTimeout(2500);
ok(await p.$('#etSl')!==null,'Sell on eToro button');await p.click('#etSl');await p.waitForTimeout(4500);
let DONE=await LS('wt_done');POS=await LS('wt_pos');const d1=DONE&&DONE[DONE.length-1];
ok(!POS[PID1],'position removed after sell');ok(d1&&Math.abs(d1.r-5)<0.05&&Math.abs(d1.pnl-12.5)<0.2,'result +5% / +$12.5 '+JSON.stringify(d1));
ok(SIM.seen.some(x=>x.op==='close'),'close sent');ok(await p.evaluate(()=>localStorage.getItem('wt_etdemo'))==='1','Demo round trip unlocks Real');
// 5 waiting order (market closed) then filled later
SIM.ids.CRBG=1002;SIM.mode='queue';const PID2=mp('CRBG');
let r=await p.evaluate(async pid=>{const x=await __wt.etBuy(pid,100,()=>{});__wt.POS[pid]={px:34,amt:100,ts:Date.now(),et:x.et};__wt.posSave();return x},PID2);
ok(r.ok&&!r.fill&&r.et.orderId&&!r.et.positionId,'waiting order kept');
Object.values(SIM.orders).forEach(o=>{if(o.state===11)o.state=3});SIM.mode='fill';
await p.evaluate(()=>__wt.etRefresh());POS=await LS('wt_pos');ok(POS[PID2].et.positionId&&POS[PID2].px===34.1,'filled later: position + real price filled in');
// 6 rejected order: message, nothing saved
SIM.mode='reject';r=await p.evaluate(async pid=>__wt.etBuy(pid,100,()=>{}),mp('KO'));ok(!r.ok&&/Insufficient funds/.test(r.msg),'reject message '+r.msg);
SIM.mode='lateReject';r=await p.evaluate(async pid=>__wt.etBuy(pid,100,()=>{}),mp('KO'));ok(!r.ok&&/Market closed/.test(r.msg),'late reject message');
SIM.mode='429';r=await p.evaluate(async pid=>__wt.etBuy(pid,100,()=>{}),mp('NVDA'));ok(!r.ok&&/Too many/.test(r.msg),'rate limit message');
SIM.mode='fill';r=await p.evaluate(async pid=>__wt.etBuy(pid,100,()=>{}),mp('ZZZZ'));ok(!r.ok&&/does not have/.test(r.msg),'unknown symbol message');
r=await p.evaluate(async pid=>__wt.etBuy(pid,100,()=>{}),mp('BRK-B'));ok(r.ok&&r.et.instrumentId===1003,'BRK-B found as BRK.B');
r=await p.evaluate(async()=>__wt.etBuy('ZZZZ|m4|2026-12-01',100,()=>{}));ok(!r.ok&&r.gate===true&&!SIM.seen.some(x=>x.op==='buy'&&x.args.rid&&/2026-12-01/.test(JSON.stringify(x.args))),'a signal that is not valid now is never sent to eToro: '+r.msg);
// 7 position already closed by the stop at eToro: clear message, manual price still works
await p.evaluate(pid=>{const o=__wt.POS[pid];__wt.POS['CRBG|m4|gone']={px:34.1,amt:100,ts:Date.now(),et:{...o.et}};__wt.posSave()},PID2);
SIM.pos={};await p.goto(URL0+'?sell='+encodeURIComponent('CRBG|m4|gone'),{waitUntil:'networkidle'});await p.waitForTimeout(2500);
if(await p.$('#etSl')){await p.click('#etSl');await p.waitForTimeout(2500);ok(/already closed/.test(await p.textContent('#etSM')),'already-closed message');
  await p.fill('#mtP','29');await p.click('#mtS');await p.waitForTimeout(500);DONE=await LS('wt_done');ok(DONE[DONE.length-1].t==='CRBG'&&DONE[DONE.length-1].r<-14,'manual stop price saved')}
else ok(false,'sell sheet for closed position');
// 8 kroner user: separate dollar field for eToro, kroner kept for My result
await p.evaluate(()=>{localStorage.setItem('wt_cur','kr');localStorage.setItem('wt_amt','2000')});
const PID3=mp('QQQ');await p.goto(URL0+'?buy='+encodeURIComponent(PID3),{waitUntil:'networkidle'});await p.waitForTimeout(1500);
if(await p.$('#etAmt')){await p.fill('#etAmt','180');await p.dispatchEvent('#etAmt','input');SIM.seen=[];await p.click('#etB');await p.waitForTimeout(3500);
  const bq=SIM.seen.find(x=>x.op==='buy');POS=await LS('wt_pos');ok(bq&&+bq.args.amount===180&&Math.abs(bq.args.stopLossRate-442)<1e-6,'$180 sent with the WOLF stop');ok(POS[PID3]&&POS[PID3].amt===2000,'2000 kr kept for My result')}
else ok(false,'dollar field for kroner users');
await p.evaluate(()=>localStorage.setItem('wt_cur','$'));
// 9 REAL money asks first; "cancel" sends nothing
await p.evaluate(()=>{const k=JSON.parse(localStorage.getItem('wt_etoro'));k.env='real';localStorage.setItem('wt_etoro',JSON.stringify(k))});
const PID4=m4s[1]?m4s[1][0]+'|m4|'+m4s[1][1].sig_d:PID1;await p.evaluate(p=>{delete __wt.POS[p];__wt.posSave()},PID4);
if(m4s[1]&&!SIM.ids[m4s[1][0]]){SIM.ids[m4s[1][0]]=2002;SIM.px[2002]=m4s[1][1].px}
await p.goto(URL0+'?buy='+encodeURIComponent(PID4),{waitUntil:'networkidle'});await p.waitForTimeout(1500);
dlgAnswer=false;SIM.seen=[];dlg.length=0;await p.click('#etB');await p.waitForTimeout(800);
ok(dlg.some(x=>/REAL MONEY/.test(x)),'real money confirm shown');ok(!SIM.seen.some(x=>x.op==='buy'),'cancel = no order');
dlgAnswer=true;await p.click('#etB');await p.waitForTimeout(3500);ok(SIM.seen.some(x=>x.op==='buy'&&x.env==='real'),'confirmed = real order');
await p.evaluate(()=>{const k=JSON.parse(localStorage.getItem('wt_etoro'));k.env='demo';localStorage.setItem('wt_etoro',JSON.stringify(k))});
// 10 100 round trips (buy -> sell) with troubles mixed in. The app waits 0.8-1.5 s between its status checks at eToro; only for this loop those waits are cut to 5 ms
await p.evaluate(()=>{const st=window.setTimeout;window.setTimeout=(f,ms,...a)=>st(f,Math.min(ms||0,5),...a)});
const syms=['PRU','CRBG','QQQ','BRK-B','NVDA','KO'];const MODES=['fill','fill','fill','fill','queue','reject','429','down'];/* fixed order, no Math.random: the same 100 rounds on every run */let good=0,bad=0,mism=0;
for(let i=0;i<100;i++){const t=syms[i%syms.length],mode=MODES[(i*5+3)%8];SIM.mode=mode;
  const res=await p.evaluate(async([t,i,sd])=>{const pid=t+'|m4|'+sd;delete __wt.POS[pid];let x;try{x=await __wt.etBuy(pid,10+i,()=>{})}catch(e){return {err:String(e)}}if(!x.ok)return {buy:x};
    __wt.POS[pid]={px:x.px||1,amt:10+i,ts:Date.now(),et:x.et};if(!x.fill)return {buy:x,queued:true};const s=await __wt.etSell(pid,()=>{});delete __wt.POS[pid];return {buy:x,sell:s}},[t,i,WOLF_SIG_D]);
  const exp=mode==='fill'?'ok':mode==='queue'?'queued':'fail';
  const got=res.err?'fail':res.queued?'queued':res.buy&&res.buy.ok&&res.sell&&res.sell.ok&&res.sell.px>0?'ok':'fail';
  if(got===exp)good++;else{mism++;console.log('round',i,t,mode,JSON.stringify(res).slice(0,200))}}
SIM.mode='fill';ok(mism===0,`100 round trips as expected (${good} ok, ${mism} wrong)`);
ok(errs.length===0,'no page errors '+errs.join(' | '));
console.log(`etoro app: ${P} passed, ${F} failed · simulated eToro calls ${SIM.calls}`);await b.close();process.exit(F?1:0)})();
