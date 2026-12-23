// Growth / decline prices (23 Dec 2026, owner: "5%, 9% in 5 minutes is not rational; the numbers of the timeframes must fit together"). Real engine data, every symbol, every timeframe.
// node -r ./_offline.js turn_size_test.js ../../index.html
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8'),b=await chromium.launch(),errs=[],T0=Date.parse(wolfData('trade/data/elc.json').at)+18e4;
const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await wolfReady(p,{px:{},clock:true,elc:false,T0});await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1');localStorage.setItem('wt_tfsel','["5m","15m","1h","4h","1d","1w"]')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1200);
const r=await p.evaluate(async()=>{const it0=__wt.D.items,o={sym:0,rows:0,bad:[],rng:[],same:0,short:0,shortMax:0,noPx:[],lad:[]},TF=['5m','10m','15m','30m','1h','2h','3h','4h','8h','1d','1w'];
 const all0=Object.keys(it0),pick=[...new Set(['MU','MO','NVDA','SPY','BTC','ETH','SOL','DOGE',...all0.filter((_,i)=>i%Math.ceil(all0.length/150)===0)])].filter(t=>it0[t]);for(const t of pick){try{await ensureCh(t)}catch(e){}const it=it0[t],cr=kind(t)==='crypto',s=daySize(it,cr),O=turnO(t,it,cr);if(!s||!O){o.noPx.push(t);continue}o.sym++;
  const L=sizeLad(it,cr),A=cr?1.10:1.18;if(!(L.length===5&&L.every((v,i)=>!i||v[1]>L[i-1][1])))o.lad.push(t);const now=Date.now(),all=[];
  for(const f of TF){const x=it.tf[f];if(!x||!(x.fmp||{}).f)continue;const Q=gdSeq(x.fmp).slice(0,4).map(([k,n])=>({grow:k==='G',d:gdTime(x,f,cr,n-1)})),R=Q.map(q=>turnR(t,it,cr,q.d,f));
   R.forEach((v,i)=>{if(!v){if(Q[i].d&&Q[i].d.getTime()>now&&Q[i].d.getTime()-now<14*864e5)o.bad.push([t,f,i,'no price']);return}o.rows++;const e=turnEnd(Q[i].d,f,cr),mv=Math.log(v.hi/O.px),nm=A*s*Math.sqrt(volUnits(O.at,e,cr));
    if(Math.abs(mv-nm)>1e-9||Math.abs(v.lo*v.hi/O.px**2-1)>1e-9)o.bad.push([t,f,i,'range is not the tested size for its time',mv,nm]);if(v.origin!==O.px)o.bad.push([t,f,i,'other start price']);
    if(e-O.at<=36e5){o.short++;o.shortMax=Math.max(o.shortMax,mv/s)}all.push({f,e,lo:v.lo,hi:v.hi})})}
  // the same moment = the same range, a later moment = never a narrower one, whatever the timeframe
  all.sort((a,b)=>a.e-b.e);for(let i=1;i<all.length;i++){const a=all[i-1],c=all[i];if(a.e===c.e?a.lo!==c.lo||a.hi!==c.hi:c.hi<a.hi-1e-9||c.lo>a.lo+1e-9)o.rng.push([t,a.f,c.f])}
  for(let i=1;i<all.length;i++)if(all[i].f!==all[i-1].f&&all[i].e===all[i-1].e)o.same++}
 const MU=it0.MU,h=phases('MU',MU);
 const D=(a,z,c)=>volUnits(Date.parse(a),Date.parse(z),c);
 return {...o,mu:{s:daySize(MU,false),c:MU.tf['1d'].ind.c,lad:sizeLad(MU,false)},h:h.replace(/<[^>]+>/g,' ').replace(/\s+/g,' '),
  u:{day:D('2026-12-16T21:00:00Z','2026-12-17T21:00:00Z'),five:D('2026-12-17T17:30:00Z','2026-12-17T17:35:00Z'),wkd:D('2026-12-19T12:00:00Z','2026-12-20T12:00:00Z'),half:D('2026-12-24T18:00:00Z','2026-12-28T04:00:00Z'),coin:D('2026-12-19T00:00:00Z','2026-12-21T00:00:00Z',true),neg:D('2026-12-18T00:00:00Z','2026-12-17T00:00:00Z')},
  vix:it0.VIX?(turnR('VIX',it0.VIX,false,new Date(Date.now()+864e5),'1h')||{}).tested:false}});
ok(r.sym>100,'real symbols checked: '+r.sym);ok(r.rows>1500,'turn prices checked: '+r.rows);ok(!r.bad.length,'every range is the tested size for its time, around one start price: '+JSON.stringify(r.bad.slice(0,4)));
ok(!r.rng.length,'one range for one moment on every timeframe, wider with time: '+JSON.stringify(r.rng.slice(0,4)));ok(r.short>20&&r.shortMax<.8,`a range of at most 1 hour ahead stays far below one normal day: ${r.short} ranges, largest ${r.shortMax.toFixed(2)} of a day`);
ok(r.same>20,'moments shared by two timeframes, all with one range: '+r.same);
ok(!r.lad.length,'normal move grows from 5m to 1W: '+r.lad.slice(0,5));
{const c=r.mu.c.slice(-200),a=[];for(let i=1;i<c.length;i++)a.push(Math.abs(Math.log(c[i]/c[i-1])));ok(r.mu.s>0&&r.mu.s<Math.max(...a)&&r.mu.lad[0][1]<.9&&r.mu.lad[0][1]>.05,'MU: normal 5-minute move is a fraction of a percent: '+JSON.stringify(r.mu.lad.map(v=>[v[0],+v[1].toFixed(2)])))}
ok(Math.abs(r.u.day-1)<1e-9,'close to close is one day');ok(r.u.five>.001&&r.u.five<.01,'five minutes at lunch: '+r.u.five);ok(r.u.wkd===0,'the weekend adds nothing for stocks');ok(r.u.half===0,'early close, Christmas and weekend add nothing: '+r.u.half);ok(Math.abs(r.u.coin-1.3)<1e-9,'a coin moves in the weekend, less: '+r.u.coin);ok(r.u.neg===0,'no time, no move');
ok(/Normal move of MU/.test(r.h)&&/Start price for every timeframe/.test(r.h)&&/tested range: 7 in 10/.test(r.h)&&/It does not say up or down/.test(r.h)&&!/(Growth|Decline) start [^↗↘]*≈/.test(r.h),'the card shows a tested range, no single forecast price: '+r.h.slice(0,200));ok(r.vix!==true,'VIX was not in the test: no 7 in 10');
ok(!errs.length,'no page errors '+errs.join('|'));console.log(`turn size: ${P} passed, ${F} failed | ${r.sym} symbols, ${r.rows} prices, no start price or history: ${r.noPx.length} (${r.noPx.slice(0,6)}) | one range at ${r.same} shared moments`);await b.close();process.exit(F?1:0)})()
