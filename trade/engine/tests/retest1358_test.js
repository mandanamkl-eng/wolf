// ChatGPT retest of build 1358 (18 Dec 2026): the cases from WOLF-1358-Retest (replay.cjs) run against THIS build, plus the
// improvements of review 7278 kept as regression checks. Clock and data are fixed; no account, no network, no orders.
// TEST = WOLF Swing (M4) signal of Thu 17 Dec 2026, reference 100, stop 95, target 105, buy limit 102.5. Times are New York.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8')
 /* made-up symbols have no candles, so the second price source is given here; the real check is tested in science_release_test.js */
 .replace('function sourceCheck(t){','function sourceCheck(t){if(/^(TEST|ZZT|ZZQ)$/.test(t))return {ok:true,fixture:true};');const b=await chromium.launch();const errs=[];
const ny=s=>{const d=new Date(s+':00Z');const o=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',timeZoneName:'shortOffset'}).formatToParts(d).find(x=>x.type==='timeZoneName').value.match(/GMT([+-]\d+)/);return d.getTime()-(+o[1])*36e5};
const T0=ny('2026-12-18T09:51');
const M={open:{TEST:{kind:'stocks',sig_d:'2026-12-17',px:100,stop:95,tg:105}},closed:[],wk:{},intense:{open:null},start:'2026-12-16',mkt:{ok:true},view:{TEST:{px:100}}};
const ctx=await b.newContext({viewport:{width:390,height:1200},serviceWorkers:'block'});await ctx.clock.install({time:T0});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.route(/data\/m4\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(M)}));
await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_inst','1')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2500);
await p.evaluate(m=>{__wt.M4=m},M);
const PID='TEST|m4|2026-12-17';
// the clock of this test jumps by hours; every case stands for "the server confirmed all parts just now" (without that WOLF names no Buy: slow_phone_test)
// one case = clock, quote age (min, null = no time), price, engine age (min). Returns what every place says about the same idea.
const run=async(at,age,px,eng)=>{await p.clock.setSystemTime(ny('2026-12-18T'+at));return p.evaluate(([age,px,eng,pid])=>{const now=Date.now();for(const k in OKS)OKS[k]=Date.now();WDIPS.okAt=()=>Date.now();
  __wt.D.at=new Date(now-eng*60e3).toISOString();window.PXL.TEST=px;delete window.PXT.TEST;pxTake('TEST',px,age==null?undefined:now-age*60e3,'test');
  const c=todayBuys().filter(x=>x[0]==='TEST').length,d=decide(pid);return {asst:c,inbox:pidState(pid),card:oppState('TEST',pid,100,102.5).k,dk:d.k,why:d.why,gate:pidGate(pid)}},[age,px,eng,PID])};
const CASES=[['09:29',1,100,1,'WAIT','wait',0],['09:31',5,100,1,'DELAYED','wait',0],['09:31',0,100,1,'READY','ok',1],['09:51',5,100,1,'READY','ok',1],['09:51',9,100,1,'DELAYED','wait',0],
  ['09:51',19,100,1,'DELAYED','wait',0],['09:51',null,100,1,'DELAYED','wait',0],['09:51',0,94,1,'STOP','wait',0],['09:51',0,100,190,'DELAYED','wait',0],['10:00',0,100,1,'EXPIRED','exp',0]];
const rows=[];
for(const [at,age,px,eng,card,inbox,asst] of CASES){const r=await run(at,age,px,eng);rows.push(`${at} age ${age} px ${px} engine ${eng} -> assistant ${r.asst} · inbox ${r.inbox} · card ${r.card} (${r.why})`);
  ok(r.card===card&&r.inbox===inbox&&r.asst===asst&&r.dk===r.card&&r.gate===(card==='READY'),`item 1 ${at} age ${age} px ${px} eng ${eng}: expected ${asst}/${inbox}/${card}, got ${JSON.stringify(r)}`)}
console.log(rows.join('\n'));
// the inbox sheet and the assistant read the same words: pre-market says wait, not buy
await run('09:29',1,100,1);const asW=await p.evaluate(()=>{const h=asstCard;__wt.BUD={amt:1000,pct:0.1};const x=h();return x.replace(/<[^>]+>/g,' ')});
ok(/TEST: wait, not a buy yet/.test(asW)&&!/Today: buy/.test(asW),'item 1: assistant before the open says WAIT for TEST | '+asW.slice(0,160));
ok(/Wait for the US open/.test(await p.evaluate(pid=>decText(decide(pid)),PID)),'item 1: inbox text before the open = wait for the US open');
ok(await p.evaluate(()=>{const G=__wt.GATE;G.expired.push('OLDX');const w=gateWhy();G.expired.pop();return /Waiting for the US open/.test(w)&&!/Deadline passed/.test(w)}),'owner screenshot 18 Dec: a "wait" headline is explained by the wait reason, not by an older expired idea');
// item 2: money and currency. USD stays USD; a local estimate only with a real rate and its time
await run('09:51',0,100,1);
const cur=await p.evaluate(()=>{const o={};for(const c of ['$','kr','€']){__wt.CUR=c;__wt.setMKV(null);o[c]=rcalcOut(100,97,50).replace(/<[^>]+>/g,'')}
  __wt.CUR='kr';__wt.setMKV({cards:[],fx:{NOK:{r:10,at:new Date(Date.now()-3600e3).toISOString()}}});o.fx=rcalcOut(100,97,50).replace(/<[^>]+>/g,'');
  __wt.setMKV({cards:[],fx:{NOK:{r:10,at:new Date(Date.now()-9*864e5).toISOString()}}});o.old=rcalcOut(100,97,50).replace(/<[^>]+>/g,'');__wt.CUR='$';__wt.setMKV(null);return o});
ok(['$','kr','€'].every(c=>/16 shares = \$1,600/.test(cur[c])&&/\$48/.test(cur[c])&&!/kr|€|NOK/.test(cur[c])),'item 2: 100/97/$50 -> 16 shares $1,600, loss $48 in USD whatever the currency setting | '+cur.kr.slice(0,80));
ok(/≈ 16,000 kr at 1 USD = 10\.00 (kr|NOK)/.test(cur.fx)&&/≈ 480 kr/.test(cur.fx),'item 2: NOK estimate only with the rate and its time | '+cur.fx.slice(0,160));
ok(!/kr|NOK/.test(cur.old),'item 2: a rate older than 3 days is not used');
const rp=await p.evaluate(()=>{const d=document.createElement('div');d.innerHTML=rcalcHtml(100,97,'TEST');document.body.appendChild(d);const i=d.querySelector('input');i.value=50;
  window.PXL.TEST=101;i.dispatchEvent(new Event('input',{bubbles:true}));const t=d.querySelector('.rco').textContent;d.remove();window.PXL.TEST=100;return t});
ok(/12 shares = \$1,212/.test(rp)&&/\$48/.test(rp),'item 2: price 100 -> 101 re-prices the open calculator: 12 shares, $1,212, $48 | '+rp.slice(0,80));
// item 3: one shared budget. $1,000, 50% a trade, my own manual trade of $900 -> at most $100 left
const bud=await p.evaluate(pid=>{__wt.BUD={amt:1000,pct:0.5};const P=__wt.POS;for(const k in P)delete P[k];P['own|XYZ|1']={own:1,t:'XYZ',px:10,amt:900};const a=sugAmt(pid);
  P['own|XYZ|1'].amt=null;const b=sugAmt(pid);delete P['own|XYZ|1'];const c=sugAmt(pid);__wt.BUD=null;return [a,b,c]},PID);
ok(bud[0]===100,'item 3: budget 1000 + own trade 900 -> suggestion 100 (was 500): '+bud[0]);
ok(bud[1]===null,'item 3: own trade without an amount -> free money unknown, no suggested amount: '+bud[1]);
ok(bud[2]===500,'item 3: no other trades -> 50% = 500: '+bud[2]);
// item 4: half day 24 Dec 2026 (US close 13:00). Model BUY of 23 Dec
const hd=[];for(const at of ['12:59','13:00','14:00']){await p.clock.setSystemTime(ny('2026-12-24T'+at));hd.push(await p.evaluate(()=>[mktState().st,mdlBuyOpen({sym:'TEST',day:'2026-12-23'})]))}
ok(hd[0][0]==='open'&&hd[0][1]===true,'item 4: 24 Dec 12:59 open, model buy window open '+hd[0]);
ok(hd[1][1]===false&&hd[2][1]===false&&hd[2][0]==='post','item 4: 24 Dec 13:00 and 14:00 -> window closed (was open at 14:00) '+hd.slice(1));
await p.clock.setSystemTime(ny('2026-12-25T11:00'));ok(await p.evaluate(()=>mktState().st)==='closed','item 4: 25 Dec holiday -> closed');
await p.clock.setSystemTime(ny('2026-12-28T09:45'));ok(await p.evaluate(()=>[mktState().st,mdlBuyOpen({sym:'TEST',day:'2026-12-24'})].join())==='open,true','item 4: Mon 28 Dec opens, buy from 24 Dec signal valid');
ok(await p.evaluate(()=>[__wt.nextTd('2026-12-24'),__wt.nyClose('2026-12-24')].join())==='2026-12-28,2026-12-24 13:00','regression 7278: 24 Dec -> 28 Dec, half day 13:00');
// item 5: a closed candle never moves; frame + real session decide when a candle ends
await p.clock.setSystemTime(ny('2026-12-18T11:00'));
const cd=await p.evaluate(()=>{window.PXT.TEST={ts:Date.now()-2e4,src:'yh',rx:Date.now()};const mk=ts=>({t:ts.map(s=>Date.parse(s)/1000),c:[99,100],h:[99,101],l:[98,99],e20:[99,99],rsi:[50,50]});
  const a=wcLive(mk(['2026-12-17T20:55:00Z','2026-12-18T14:30:00Z']),{px:109},'5m','TEST').c[1],b=wcLive(mk(['2026-12-18T14:30:00Z','2026-12-18T14:35:00Z']),{px:109},'5m','TEST').c[1],
    c=wcLive(mk(['2026-12-18T14:30:00Z','2026-12-18T15:30:00Z']),{px:109},'1h','TEST'),d=wcLive(mk(['2026-12-17T14:30:00Z','2026-12-18T14:30:00Z']),{px:109},'1d','TEST'),e=wcLive(mk(['2026-12-17T14:30:00Z','2026-12-18T14:30:00Z']),{px:109},null,'TEST').c[1];
  return [a,b,c.c[1],!!c.lc,c.e20[1].toFixed(2),d.c[1],e]});
ok(cd[0]===100&&cd[1]===100,'item 5: 09:30 candle stays closed at 11:00 (was 100 -> 109): '+cd.slice(0,2));
ok(cd[2]===109&&cd[3]&&cd[4]==='99.95','item 5: the open 10:30 1-hour candle follows the live price; EMA20 uses the same close, RSI labelled closed: '+cd.slice(2,5));
ok(cd[5]===109&&cd[6]===100,'item 5: open daily candle moves; unknown frame never moves: '+cd.slice(5));
// regressions kept from 7278 (review 1358 §4): share count rounded first, no-time price not fresh, pre-open price, risk cover
await p.clock.setSystemTime(T0);
ok(/0\.33 shares/.test(await p.evaluate(()=>rcalcOut(100,97,1).replace(/<[^>]+>/g,''))),'regression: 0.01-share steps rounded down');
ok(await p.evaluate(()=>{window.PXL.ZQA=100;delete window.PXT.ZQA;pxTake('ZQA',100,undefined,'t');return pxStale('ZQA')}),'regression: price without time is never fresh');
ok(await p.evaluate(()=>{delete window.PXT.ZQB;pxTake('ZQB',100,Date.parse('2026-12-18T14:20:00Z'),'t');return pxStale('ZQB')}),'regression: pre-open price is not a session price');
// ===== P0 list (18 Dec 09:55) =====
// P0-1 broker check: position 12 with a close request. Fake keys and a fake broker answer only (no real key, no real broker).
const ETP=await p.evaluate(()=>__wt.ETPROXY());let ETA=null;await p.route(u=>String(u).startsWith(ETP),r=>ETA==='down'?r.abort():r.fulfill({contentType:'application/json',body:JSON.stringify(ETA)}));
const rec=async ans=>{ETA=ans;return p.evaluate(async()=>{localStorage.setItem('wt_etoro',JSON.stringify({api:'FAKE-TEST',usr:'FAKE-TEST',env:'demo'}));const P=__wt.POS;for(const k in P)delete P[k];
  P['ZZ|m4|2026-12-17']={px:100,amt:1000,t:'ZZ',et:{positionId:12,closeReq:true}};const r=await __wt.etRecon(true);return {r:JSON.parse(JSON.stringify(r)),h:etReconHTML().replace(/<[^>]+>/g,' ')}})};
let e1=await rec({ok:true,data:{clientPortfolio:{positions:[{positionID:12,instrumentID:1}]}}});
ok(e1.r.still.includes('ZZ')&&!/Close confirmed/.test(e1.h),'P0-1: position 12 still in the list -> "close requested but still open"');
e1=await rec({ok:true,data:{}});ok(e1.r.err==='shape'&&/UNKNOWN/.test(e1.h)&&!/Close confirmed|sold at eToro/.test(e1.h),'P0-1: ok=true with data={} -> status UNKNOWN, never "Close confirmed" | '+e1.h.slice(0,120));
e1=await rec('down');ok(e1.r.err==='net'&&/UNKNOWN/.test(e1.h),'P0-1: network error after a check -> UNKNOWN with the last good check, not the old result');
e1=await rec({ok:true,data:{clientPortfolio:{positions:[]}}});ok(e1.r.closed.includes('ZZ')&&/not seen in the open list/.test(e1.h)&&!/Close confirmed/.test(e1.h),'P0-1: empty list is not proof of a sale -> "not seen in the open list, check the execution"');
await p.evaluate(()=>{localStorage.removeItem('wt_etoro');const P=__wt.POS;for(const k in P)delete P[k]});
// P0-2 sell form: entry 100, value 1000, last 110. Empty, 0 and -1 are refused; nothing is booked and the trade stays open
const sell=async v=>p.evaluate(async v=>{const P=__wt.POS;for(const k in P)delete P[k];P['QQ|m4|2026-12-10']={px:100,amt:1000,t:'QQ'};window.PXL.QQ=110;window.alert=()=>{};const n0=JSON.parse(localStorage.getItem('wt_done')||'[]').length;
  askSold('QQ|m4|2026-12-10');const m=document.getElementById('sheet');m.querySelector('#mtP').value=v;m.querySelector('#mtS').click();await new Promise(r=>setTimeout(r,50));
  const d=JSON.parse(localStorage.getItem('wt_done')||'[]');const s=document.getElementById('sheet');if(s)s.remove();return {open:!!P['QQ|m4|2026-12-10'],n:d.length-n0,last:d[d.length-1]||null}},v);
for(const v of ['','0','-1']){const r=await sell(v);ok(r.open&&r.n===0,`P0-2: sale price "${v}" -> refused, trade stays open, nothing booked (was +100 / −1010)`)}
let sr=await sell('105');ok(!sr.open&&sr.n===1&&sr.last.px===105&&sr.last.pnl===50&&sr.last.id,'P0-2: sale at 105 -> exit price, +$50 and a unique id saved');
const sf=await p.evaluate(async()=>{const P=__wt.POS;P['QR|m4|2026-12-10']={px:100,amt:1000,t:'QR'};window.alert=()=>{};const si=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){if(k==='wt_done'||k==='wt_dlife')throw new Error('QuotaExceededError');return si.call(this,k,v)};
  askSold('QR|m4|2026-12-10');const m=document.getElementById('sheet');m.querySelector('#mtP').value='105';m.querySelector('#mtS').click();await new Promise(r=>setTimeout(r,50));Storage.prototype.setItem=si;const s=document.getElementById('sheet');if(s)s.remove();return !!P['QR|m4|2026-12-10']});
ok(sf,'P0-2: storage refuses the history write -> the open trade is NOT removed');
// P0-3 ledger: 500 wins of $1 + one loss of $10 -> all-time 490, list keeps 500
const lg=await p.evaluate(()=>{localStorage.removeItem('wt_done');localStorage.removeItem('wt_dlife');__wt.ledgerReset();const a=[];for(let i=0;i<500;i++)a.push({t:'W',r:1,pnl:1,ts:i});doneAdd(a);doneAdd([{t:'L',r:-1,pnl:-10,ts:501}]);
  return [dlifeGet().pnl,dlifeGet().n,JSON.parse(localStorage.getItem('wt_done')).length,JSON.parse(localStorage.getItem('wt_dlife')).cut]});
ok(lg[0]===490&&lg[1]===501&&lg[2]===500&&lg[3]===true,'P0-3: 500 × +$1 and one −$10 -> all-time +$490 over 501 (was 489); list keeps 500, marked as cut: '+lg);
ok(await p.evaluate(()=>{doneAdd([{t:'U',r:null,pnl:null,ts:9}]);return dlifeGet().unk===1&&dlifeGet().pnl===490}),'P0-3: unknown result counted as unknown, not as 0 profit');
// P0-5 logging a past trade never shows an order button
const lp=await p.evaluate(async()=>{localStorage.setItem('wt_etoro',JSON.stringify({api:'FAKE-TEST',usr:'FAKE-TEST',env:'demo'}));askBought('TEST|m4|2026-12-17','past');await new Promise(r=>setTimeout(r,100));const m=document.getElementById('sheet');const h=m?m.innerHTML:'';if(m)m.remove();localStorage.removeItem('wt_etoro');return /Buy on eToro|data-etbuy|etGo/i.test(h)});
ok(!lp,'P0-5: "I already bought it earlier: log it" shows no send-order button');
// P0-6 last amount is not put back into the form when the budget has no room
ok(await p.evaluate(()=>{__wt.BUD={amt:1000,pct:0.5};const P=__wt.POS;for(const k in P)delete P[k];P['own|X|1']={own:1,t:'X',px:1,amt:1000};localStorage.setItem('wt_amt','700');askBought('TEST|m4|2026-12-17','past');const m=document.getElementById('sheet');const v=m.querySelector('#mtA').value;m.remove();delete P['own|X|1'];__wt.BUD=null;return v===''}),'P0-6: no free money -> amount field empty, not the last amount');
// §3 news: one symbol with three stories -> exactly three unique rows on the Watchlist tab; Before the open uses the calendar; offline is not "no news"
await p.clock.setSystemTime(ny('2026-12-21T08:00'));   // Monday 08:00 New York
let NW={at:'2026-12-21T13:00:00Z',market:[{t:'Fri after close',u:'u1',at:'2026-12-18 21:30',g:'US'},{t:'Sunday',u:'u2',at:'2026-12-20 15:00',g:'US'},{t:'Mon 08:00',u:'u3',at:'2026-12-21 12:59',g:'US'},{t:'Thu old',u:'u4',at:'2026-12-17 22:00',g:'US'}],sym:{WLX:[{t:'a',u:'x1',at:'2026-12-21 10:00'},{t:'b',u:'x2',at:'2026-12-21 09:00'},{t:'c',u:'x3',at:'2026-12-21 08:00'}]}};
await p.route(/data\/news\.json/,r=>NW==='down'?r.abort():r.fulfill({contentType:'application/json',body:JSON.stringify(NW)}));
const nw=await p.evaluate(async()=>{__wt.NEWS=null;await __wt.loadNews(true);window.__nw=1;return 1});
const nrows=await p.evaluate(async()=>{const F=__wt.FAV;F.length=0;F.push('WLX');__wt.PAGE='news';__wt.NG='watch';await __wt.newsPage();const a=[...document.querySelectorAll('#view .nrow b')].map(x=>x.textContent);__wt.NG='pre';await __wt.newsPage();const b=[...document.querySelectorAll('#view .tabs + .sum .nrow b,#view .tabs + #dayHub + .sum .nrow b')].map(x=>x.textContent);return [a,b]}).catch(e=>String(e));
ok(Array.isArray(nrows)&&nrows[0].length===3&&new Set(nrows[0]).size===3,'§3: Watchlist, 1 symbol with 3 stories -> exactly 3 unique rows (was 6): '+JSON.stringify(nrows[0]||nrows));
ok(Array.isArray(nrows)&&[...nrows[1]].sort().join()==='Fri after close,Mon 08:00,Sunday','§3: Before the open (Mon 08:00) = Fri after close + Sunday + Mon 08:00, not Thursday: '+JSON.stringify(nrows[1]));
NW='down';await p.waitForTimeout(5200);   // a file is shared for 5 s
const off=await p.evaluate(async()=>{__wt.NEWS=null;__wt.NEWS_OK=0;await __wt.loadNews(true);__wt.NG='all';await __wt.newsPage();return document.getElementById('view').textContent});
ok(/could not be loaded/.test(off)&&/not the same as "no news"/.test(off),'§3: network error shows "could not be loaded", not "no news"');
await p.evaluate(()=>{__wt.PAGE='trade';render()});
// §3 Copy: only "Copied" when the browser confirms
const cp=await p.evaluate(async()=>{const b=document.createElement('button');b.className='cpy';b.dataset.cp='123.45';b.textContent='x';document.body.appendChild(b);const w=navigator.clipboard.writeText;navigator.clipboard.writeText=()=>Promise.reject(new Error('denied'));b.click();await new Promise(r=>setTimeout(r,50));navigator.clipboard.writeText=w;const t=b.textContent;b.remove();return t});
ok(!/Copied/i.test(cp)&&/by hand/.test(cp),'§3: clipboard refused -> no "Copied", select by hand: '+cp);
// §3 Next check names the idea's own deadline: 09:40 with a 10:00 window is not "US close 16:00"
await p.clock.setSystemTime(ny('2026-12-18T09:40'));const nc=await p.evaluate(()=>{for(const k in OKS)OKS[k]=Date.now();WDIPS.okAt=()=>Date.now();__wt.D.at=new Date(Date.now()-60e3).toISOString();window.PXL.TEST=100;delete window.PXT.TEST;pxTake('TEST',100,Date.now()-30e3,'t');return tdNext().replace(/<[^>]+>/g,'')});
ok(/entry window for TEST ends/.test(nc),'§3: Next check at 09:40 = the 10:00 entry window of TEST, not the US close: '+nc);
// §3 closed and open To do: 1 exit, 0 ready, 2 waiting -> the same three numbers; exits above ideas
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`retest 1358: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
