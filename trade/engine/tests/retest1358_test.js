// ChatGPT retest of build 1358 (18 Dec 2026): the cases from WOLF-1358-Retest (replay.cjs) run against THIS build, plus the
// improvements of review 7278 kept as regression checks. Clock and data are fixed; no account, no network, no orders.
// TEST = WOLF Swing (M4) signal of Thu 17 Dec 2026, reference 100, stop 95, target 105, buy limit 102.5. Times are New York.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2],'utf8');const b=await chromium.launch();const errs=[];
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
// one case = clock, quote age (min, null = no time), price, engine age (min). Returns what every place says about the same idea.
const run=async(at,age,px,eng)=>{await p.clock.setSystemTime(ny('2026-12-18T'+at));return p.evaluate(([age,px,eng,pid])=>{const now=Date.now();
  __wt.D.at=new Date(now-eng*60e3).toISOString();window.PXL.TEST=px;delete window.PXT.TEST;pxTake('TEST',px,age==null?undefined:now-age*60e3,'test');
  const c=todayBuys().filter(x=>x[0]==='TEST').length,d=decide(pid);return {asst:c,inbox:pidState(pid),card:oppState('TEST',pid,100,102.5).k,dk:d.k,why:d.why,gate:pidGate(pid)}},[age,px,eng,PID])};
const CASES=[['09:29',1,100,1,'WAIT','wait',0],['09:31',5,100,1,'DELAYED','wait',0],['09:31',0,100,1,'READY','ok',1],['09:51',9,100,1,'READY','ok',1],
  ['09:51',19,100,1,'DELAYED','wait',0],['09:51',null,100,1,'DELAYED','wait',0],['09:51',0,94,1,'STOP','wait',0],['09:51',0,100,190,'DELAYED','wait',0],['10:00',0,100,1,'EXPIRED','exp',0]];
const rows=[];
for(const [at,age,px,eng,card,inbox,asst] of CASES){const r=await run(at,age,px,eng);rows.push(`${at} age ${age} px ${px} engine ${eng} -> assistant ${r.asst} · inbox ${r.inbox} · card ${r.card} (${r.why})`);
  ok(r.card===card&&r.inbox===inbox&&r.asst===asst&&r.dk===r.card&&r.gate===(card==='READY'),`item 1 ${at} age ${age} px ${px} eng ${eng}: expected ${asst}/${inbox}/${card}, got ${JSON.stringify(r)}`)}
console.log(rows.join('\n'));
// the inbox sheet and the assistant read the same words: pre-market says wait, not buy
await run('09:29',1,100,1);const asW=await p.evaluate(()=>{const h=asstCard;__wt.BUD={amt:1000,pct:0.1};const x=h();return x.replace(/<[^>]+>/g,' ')});
ok(/TEST: wait, not a buy yet/.test(asW)&&!/Today: buy/.test(asW),'item 1: assistant before the open says WAIT for TEST | '+asW.slice(0,160));
ok(/Wait for the US open/.test(await p.evaluate(pid=>decText(decide(pid)),PID)),'item 1: inbox text before the open = wait for the US open');
// item 2: money and currency. USD stays USD; a local estimate only with a real rate and its time
await run('09:51',0,100,1);
const cur=await p.evaluate(()=>{const o={};for(const c of ['$','kr','€']){__wt.CUR=c;__wt.setMKV(null);o[c]=rcalcOut(100,97,50).replace(/<[^>]+>/g,'')}
  __wt.CUR='kr';__wt.setMKV({cards:[],fx:{NOK:{r:10,at:new Date(Date.now()-3600e3).toISOString()}}});o.fx=rcalcOut(100,97,50).replace(/<[^>]+>/g,'');
  __wt.setMKV({cards:[],fx:{NOK:{r:10,at:new Date(Date.now()-9*864e5).toISOString()}}});o.old=rcalcOut(100,97,50).replace(/<[^>]+>/g,'');__wt.CUR='$';__wt.setMKV(null);return o});
ok(['$','kr','€'].every(c=>/16 shares = \$1,600/.test(cur[c])&&/\$48/.test(cur[c])&&!/kr|€|NOK/.test(cur[c])),'item 2: 100/97/$50 -> 16 shares $1,600, loss $48 in USD whatever the currency setting | '+cur.kr.slice(0,80));
ok(/≈ 16 000 NOK at 1 USD = 10\.00 NOK/.test(cur.fx)&&/≈ 480 NOK/.test(cur.fx),'item 2: NOK estimate only with the rate and its time | '+cur.fx.slice(0,160));
ok(!/NOK/.test(cur.old),'item 2: a rate older than 3 days is not used');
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
const cd=await p.evaluate(()=>{const mk=ts=>({t:ts.map(s=>Date.parse(s)/1000),c:[99,100],h:[99,101],l:[98,99],e20:[99,99],rsi:[50,50]});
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
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`retest 1358: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
