// Owner 25 Dec 2026: the new design goes to the live app in one step. Before that: what a phone has saved with the live build
// (watchlist, own trades, finished trades and totals, budget, PIN lock, linked eToro keys, alert switches) must open in the new build,
// and after the new build has written to it, it must still open in the live build (the way back, if the move is undone).
// Each build writes with its own functions; nothing is typed into storage by this test except the "installed" mark.
// Run: WOLF_OLD_TRADE=<trade folder of the live build> WOLF_TEST_DATA=<data> node -r ./_offline.js saved_data_move_test.js ../../index.html
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
(async()=>{const OLD=process.env.WOLF_OLD_TRADE;if(!OLD||!fs.existsSync(path.join(OLD,'index.html'))){console.log('saved data move: not run, WOLF_OLD_TRADE (the live build) was not given: 0 passed, 0 failed');process.exit(0)}
let P=0,F=0;const ok=(c,m)=>{if(c)P++;else F++;console.log(c?'ok  ':'FAIL',m)};
const NEWD=path.dirname(path.resolve(process.argv[2]||WOLF_INDEX));const hook=h=>{if(!h.includes('window.__wt={'))throw new Error('no test handle in page');return h.replace('window.__wt={','window.__ev=s=>eval(s);window.__wt={')};
const bld=d=>(fs.readFileSync(path.join(d,'index.html'),'utf8').match(/const BUILD='(\d+)'/)||[])[1];
const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});let dir=OLD;const TY={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
await ctx.route(u=>u.hostname==='mandanamkl-eng.github.io'&&/^\/wolf\/trade\/([^/]*\.(html|js|css)|version\.json|(fonts|logos|past)\/.*)?$/.test(u.pathname)&&!/\/sw\.js$/.test(u.pathname),r=>{const u=new URL(r.request().url());let f=u.pathname.replace(/^\/wolf\/trade\//,'')||'index.html';const fp=path.join(dir,f);
  if(!fp.startsWith(dir)||!fs.existsSync(fp))return r.fulfill({status:404,body:'not in this build'});let body=fs.readFileSync(fp);if(f==='index.html')body=hook(body.toString());return r.fulfill({body,contentType:TY[path.extname(f)]||'application/octet-stream'})});
await ctx.addInitScript(()=>{try{localStorage.setItem('wt_inst','1')}catch(e){}});
const open=async d=>{dir=d;const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));await p.goto('https://mandanamkl-eng.github.io/wolf/trade/index.html');await p.waitForTimeout(3000);return p};
const ev=(p,s)=>p.evaluate(s=>window.__ev(s),s);
const LS=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('wt_')).map(k=>[k,localStorage.getItem(k)])));
const state=async p=>JSON.parse(await ev(p,`JSON.stringify({fav:FAV,pos:POS,done:DONE,life:dlifeGet(),bud:BUD,cur:CUR,np:JSON.parse(localStorage.getItem('wt_np')||'{}'),lock:!!lockCfg(),b:BUILD})`));
const pin=async(p,code)=>{if(!(await p.$('#wtLock')))return 'no lock shown';await p.fill('#lkP',code);await p.click('#lkG');await p.waitForTimeout(2500);return (await p.$('#wtLock'))?'still locked':'open'};
const keys=p=>p.evaluate(async()=>{await WSEC.ready;let e='',k=null;try{k=await WSEC.keys()}catch(x){e=x.wsec||String(x)}return {st:WSEC.state(),k,e}});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const ob=bld(OLD),nb=bld(NEWD);ok(ob&&nb&&ob!==nb,'two different builds: live '+ob+' and new '+nb);

// 1. the LIVE build saves a phone's data with its own functions
let p=await open(OLD);
await ev(p,`FAV=['NVDA','BTC','MU'];saveFav();BUD={amt:5000,pct:0.1};budSave();POS['NVDA|4h|2026-12-08 13:30']={px:129.72,amt:500,cur:CUR,ts:1797000000000};POS['MU|own|1']={px:98.5,amt:300,cur:CUR,ts:1797000000001,own:true};posSave();
  doneAdd([{t:'AMD',pid:'AMD|4h|2026-11-20 14:30',sys:'4h',amt:400,cur:CUR,in:120,px:126,r:5,pnl:20,kind:'logged sale',at:1796000000000},{t:'KO',pid:'KO|own|2',sys:'own',amt:200,cur:CUR,in:60,px:57,r:-5,pnl:-10,kind:'logged sale',at:1796100000000}]);
  localStorage.setItem('wt_np',JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('wt_np')||'{}'),{allsell:true})));0`);
await p.evaluate(async()=>{await WSEC.ready;await WSEC.keysSave({api:'api-key-for-this-test',usr:'user-key-for-this-test',env:'demo'});localStorage.setItem('wt_lock',JSON.stringify({id:null,pk:await WSEC.pinMake('4821')}))});
await p.waitForTimeout(800);const s0=await state(p),l0=await LS(p),k0=await keys(p);
ok(s0.fav.length===3&&Object.keys(s0.pos).length===2&&s0.done.length===2&&s0.life.n===2&&s0.life.won===1&&s0.bud.amt===5000&&s0.lock&&k0.st==='open'&&k0.k&&k0.k.api==='api-key-for-this-test','live build saved: 3 names, 2 open trades, 2 finished (1 won), budget 5000, PIN lock, eToro keys | '+Object.keys(l0).sort().join(' '));
ok(!/api-key-for-this-test/.test(JSON.stringify(l0)),'the eToro keys are not readable in the saved text');ok(!p.errs.length,'live build: no page errors '+p.errs.join(' | '));await p.close();

// 2. the NEW build opens that data
p=await open(NEWD);ok((await ev(p,'BUILD'))===nb,'now the new build is open');
ok(await p.$('#wtLock')!==null,'new build: the lock made by the live build is asked');
ok((await pin(p,'0000'))==='still locked','new build: a wrong PIN does not open');ok((await pin(p,'4821'))==='open','new build: the PIN set in the live build opens');
const s1=await state(p),l1=await LS(p),k1=await keys(p);
ok(same(s1.fav,s0.fav),'watchlist the same | '+s1.fav);ok(same(s1.pos,s0.pos),'open trades the same | '+Object.keys(s1.pos));ok(same(s1.done,s0.done)&&same(s1.life,s0.life),'finished trades and totals the same | '+JSON.stringify(s1.life));
ok(same(s1.bud,s0.bud)&&s1.cur===s0.cur,'budget and currency the same');ok(s1.np.allsell===true&&same(s1.np.lv,s0.np.lv),'alert switches the same | '+JSON.stringify(s1.np));
ok(k1.st==='open'&&k1.k&&k1.k.api==='api-key-for-this-test'&&k1.k.usr==='user-key-for-this-test'&&k1.k.env==='demo','eToro keys saved by the live build open in the new build | '+k1.st+' '+k1.e);
{const gone=Object.keys(l0).filter(k=>!(k in l1)),ch=Object.keys(l0).filter(k=>k in l1&&l1[k]!==l0[k]);ok(!gone.length,'new build removed none of the saved items | removed: '+gone);console.log('     rewritten by the new build on opening: '+(ch.join(' ')||'none')+' | added: '+Object.keys(l1).filter(k=>!(k in l0)).join(' '))}
ok(!p.errs.length,'new build: no page errors '+p.errs.join(' | '));
// 3. the NEW build writes: one more name, one more trade, one more finished trade, the turn alarm switch
await ev(p,`FAV=['SOL',...FAV];saveFav();POS['AVGO|own|3']={px:210,amt:250,cur:CUR,ts:1798100000000,own:true};posSave();doneAdd([{t:'ZTS',pid:'ZTS|own|4',sys:'own',amt:100,cur:CUR,in:150,px:153,r:2,pnl:2,kind:'logged sale',at:1798100000001}]);
  localStorage.setItem('wt_np',JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('wt_np')||'{}'),{turn:true})));0`);
await p.waitForTimeout(500);const s2=await state(p);ok(s2.fav.length===4&&Object.keys(s2.pos).length===3&&s2.done.length===3&&s2.life.n===3&&s2.np.turn===true,'new build saved one more of each and the turn alarm switch');await p.close();

// 4. the way back: the LIVE build opens what the new build left
p=await open(OLD);ok((await ev(p,'BUILD'))===ob,'now the live build is open again');
ok(await p.$('#wtLock')!==null&&(await pin(p,'4821'))==='open','live build: the lock is asked and the PIN opens');
const s3=await state(p),k3=await keys(p);
ok(same(s3.fav,s2.fav),'back: watchlist the same, with the new name | '+s3.fav);ok(same(s3.pos,s2.pos),'back: open trades the same, with the new one | '+Object.keys(s3.pos));
ok(same(s3.done,s2.done)&&s3.life.n===3&&s3.life.won===2&&s3.life.pnl===12,'back: finished trades and totals the same | '+JSON.stringify(s3.life));
ok(same(s3.bud,s0.bud)&&s3.np.allsell===true,'back: budget and alert switches the same');
ok(k3.st==='open'&&k3.k&&k3.k.api==='api-key-for-this-test','back: eToro keys open in the live build | '+k3.st+' '+k3.e);
await p.evaluate(()=>{document.getElementById('q').value='NVDA';document.getElementById('f').requestSubmit()});await p.waitForTimeout(2500);
ok(!p.errs.length,'back: the live build runs with no page errors, also on a stock page '+p.errs.join(' | '));await p.close();

// 5. and forward once more (a phone that went back and gets the new build again)
p=await open(NEWD);ok((await pin(p,'4821'))==='open','forward again: PIN opens');const s4=await state(p),k4=await keys(p);
ok(same(s4.fav,s2.fav)&&same(s4.pos,s2.pos)&&same(s4.done,s2.done)&&s4.np.turn===true&&k4.st==='open','forward again: everything as the new build left it, turn alarm switch still on');
await p.evaluate(()=>{document.getElementById('q').value='NVDA';document.getElementById('f').requestSubmit()});await p.waitForTimeout(2500);ok(!p.errs.length,'forward again: no page errors '+p.errs.join(' | '));
console.log(`saved data move: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
