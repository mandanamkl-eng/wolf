// owner, 30 Dec 2026: "plan the whole system so that you no longer check one by one: check them all against each other". Every name, 13 timeframes, every place that shows a coming price, a date, a direction or a line.
// Limits 1 to 9 were set by the judge, not by the thread that made the calculation. Red = the name of the limit, how many, the five worst.   node -r ./_offline.js cross_check_test.js [index.html]
// Real data: WOLF_TEST_DATA=<folder>. Proof that each limit can turn red: cross_check_plants.js
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/,'').replace('window.__wt={','window.__ev=s=>eval(s);window.__wt={'),b=await chromium.launch(),errs=[],T0=Date.parse(wolfData('trade/data/elc.json').at)+18e4;
const p=await (await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})).newPage();p.on('pageerror',e=>errs.push(e.message));
await wolfReady(p,{px:{},clock:true,elc:false,T0});await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await p.addInitScript(()=>{localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1000);
const run=async()=>{const W=__wt.D,I=W.items,TFS=['5m','10m','15m','30m','1h','2h','3h','4h','8h','1d','1w','2w','1M'],L={},o={names:0,charts:0,prices:0,mom:0,momN:0,none:[],past1:0,lines:0,near:0},sg=v=>Math.abs(v)<5e-4?0:v>0?1:-1;
 const hit=(k,t,f,sz,why)=>{(L[k]=L[k]||{n:0,bad:[]}).bad.push([t,f,Number.isFinite(sz)?+sz.toFixed(3):0,why])},see=(k,n=1)=>{(L[k]=L[k]||{n:0,bad:[]}).n+=n};
 const rowsOf=(it,cr,f)=>{const x=(it.tf||{})[f];return x&&(x.fmp||{}).f?gdSeq(x.fmp).slice(0,4).map(([k,n])=>({grow:k==='G',c:n,d:gdTime(x,f,cr,n-1)})):[]};
 await ensureCh('SPY');await ensureCh('BTC');
 let nn=0;const at1=W.at,at0=Date.parse(at1);
 for(const t of Object.keys(I)){try{await ensureCh(t)}catch(e){}const it=I[t],cr=kind(t)==='crypto',O=turnO(t,it,cr),s=daySize(it,cr);if(!O||!(s>0)){o.none.push(t);continue}o.names++;const RG=new Map(),M=new Map(),um=e=>(cr?.67:.76)*s*Math.sqrt(volUnits(O.at,e,cr)),mn=moonNow(t,it);
  if(Math.abs(Math.log(O.px/(pxNow(t)||it.px)))>.5*s)o.pre=(o.pre||0)+1;
  for(const f of TFS){const x=(it.tf||{})[f];if(!x||!x.pc||!x.pc.length)continue;o.charts++;
   // 5: one set of lines
   see('5 R1 / S1');const A=srOne(t,it,f),r1=A.r[0],s1=A.s[0];if(r1&&r1<=O.px||s1&&s1>=O.px)hit('5 R1 / S1',t,f,9,'a line on the wrong side of the price');
   try{const q0=cur;let g;cur=t;try{g=sigChart(x,null,f)}finally{cur=q0}if(g){const R=(/>R ([^<]+)</.exec(g)||[])[1],S=(/>S ([^<]+)</.exec(g)||[])[1];if((r1!=null?N(r1):undefined)!==R||(s1!=null?N(s1):undefined)!==S)hit('5 R1 / S1',t,f,9,`the price cycle chart draws R ${R} S ${S}, WOLF chart R ${r1} S ${s1}`);o.lines++}}catch(e){hit('5 R1 / S1',t,f,9,String(e).slice(0,80))}
   const Q=rowsOf(it,cr,f);if(!Q.length)continue;const Y=turnPath(t,it,cr,Q,f),D1=dirOne(t,it,cr,f),WV=wavePath(t,it,x,f,cr,gdEnd(x)),G=TFM[f]*6e4,first=Y.findIndex((v,i)=>v&&Q[i].d&&+Q[i].d>Date.now());let e0=O.at,p0=O.px;
   // 1: one direction
   if(first>=0){see('1 direction');const a=sg(Y[first].px/O.px-1),all={card:a,estimate:D1?D1.up==null?0:D1.up?1:-1:9,list:(v=>v==null?0:v?1:-1)(dirNow(t,it,f)),wave:WV.length>1&&first===0?sg(WV[1].u/WV[0].u-1):a,moon:mn&&mn.f===f?({up:1,dn:-1})[mn.nx]||0:a};
    if(Object.values(all).some(v=>v!==a))hit('1 direction',t,f,1,JSON.stringify(all));o.momN++;if(a&&(x.up?1:-1)!==a)o.mom++;
    see('2 dates');if(!D1||Math.abs(D1.d-Q[first].d)>G)hit('2 dates',t,f,D1?Math.abs(D1.d-Q[first].d)/G:9,'estimate and card')}
   Y.forEach((v,i)=>{const q=Q[i],e=v&&v.e;if(!q.d||+q.d<=Date.now())return;
    // 9: a real price, dates in the future and rising
    see('9 empty or impossible');if(!v||!(v.px>0)||!Number.isFinite(v.px)||!(e>Date.now()-864e5)){hit('9 empty or impossible',t,f,9,'row '+i+' '+(v&&v.px));return}if(!(e>e0))hit('9 empty or impossible',t,f,9,'date not after the one before');o.prices++;
    // 2: the same date in the wave
    const w=WV.find(c=>c.k&&c.b===q.c);if(w){see('2 dates');if(Math.abs(w.d-q.d)>G)hit('2 dates',t,f,Math.abs(w.d-q.d)/G,'Wave forecast and card');}
    // 3: one date, one price
    see('3 one date, one price');for(const [wh,u] of [['another timeframe',M.get(e)],['Wave forecast',w&&w.u],['under the finger',turnAt(t,it,cr,e,f)]])if(u&&Math.abs(u/v.px-1)>5e-4)hit('3 one date, one price',t,f,100*Math.abs(u/v.px-1),`${wh} ${u} / ${v.px}`);if(!M.has(e))M.set(e,v.px);
    // 4: not further than the usual move allows
    see('4 usual move');const mv=Math.log(v.px/O.px),wide=Math.log(v.hi7/O.px);if(!(Math.abs(mv)<=1.5*wide+1e-9))hit('4 usual move',t,f,Math.abs(mv)/wide,`${v.px} from ${O.px}`);
    // 10: the tested range (range.js): one per moment in every timeframe, the start price inside, and the shown price inside (allowed outside in 1 of 1,000: the row then says "less likely")
    if(typeof band8==='function'&&!TNOT.test(t)){const g=band8(t,it,cr,e);if(g&&g!=='wait'&&!g.far){see('10 range');o.rg=(o.rg||0)+1;if(!(g.lo<O.px&&O.px<g.hi))hit('10 range',t,f,9,`${g.lo} to ${g.hi} does not hold the start price ${O.px}`);const s0=RG.get(e),wd=Math.log(g.hi/g.lo);if(s0&&Math.abs(s0-wd)>1e-9)hit('10 range',t,f,9,'two ranges for one moment');RG.set(e,wd);if(v.px<g.lo||v.px>g.hi)(o.outr=o.outr||[]).push([t,f,Math.abs(mv),`${v.px} is outside ${g.lo} to ${g.hi}`])}else if(!g||g==='wait')o.norg=(o.norg||0)+1}
    // 5: a price does not run through R1 / S1 of its own chart by more than a quarter of the usual move. A line nearer than that quarter cannot hold a price without a jump when the price passes the line (limit 7): then up to one step, three quarters of the usual move
    const ln=mv>0?r1:s1;if(ln){see('5 R1 / S1');const D=Math.abs(Math.log(ln/O.px)),u=um(e),ov=(Math.abs(mv)-D)/u;if(ov>1e-6)o.past1++;if(D<.25*u)o.near++;if(ov>(D<.25*u?.75:.5))hit('5 R1 / S1',t,f,ov,`${v.px} is past ${mv>0?'R':'S'} ${ln}, price now ${O.px}`);else if(D>=.25*u&&ov>.25)(o.quart=o.quart||[]).push([t,f,ov,`${v.px} is past ${ln}, price now ${O.px}`])}
    // 6: growth rises, decline falls
    if(v.kind==='g'||v.kind==='d'){const nx=Y[i+1],g=v.kind==='g'?1:-1;see('6 order');if(!(g*(p0-v.px)>0)||nx&&!(g*(nx.px-v.px)>0))hit('6 order',t,f,100*Math.abs(v.px/p0-1),`${v.kind}: ${p0}, ${v.px}, ${nx&&nx.px}`)}
    e0=e;p0=v.px})}
  {let w=0;for(const [e,x] of [...RG].sort((a,b)=>a[0]-b[0])){if(x<w-1e-9)hit('10 range',t,'',9,'a later date has a narrower range');w=Math.max(w,x)}}
  // 7 and 8: the price moved 1%; two phones that saw different ticks, with one price file
  const px0=(window.PXL||{})[t],pt0=(window.PXT||{})[t],ps0=(window.PX5||{})[t],c=it.tf['5m']&&it.tf['5m'].pc,c0=c&&c.slice();window.PXL=window.PXL||{};window.PXT=window.PXT||{};window.PX5=window.PX5||{};
  const all=()=>[turnO(t,it,cr).px,TFS.map(f=>{const Q=rowsOf(it,cr,f).filter(q=>q.d);return Q.length?turnPath(t,it,cr,Q,f).map(v=>v&&v.px):[]})],set=(tick,file)=>{window.PXL[t]=O.px*tick;window.PXT[t]={ts:Date.now()-1000};window.PX5[t]={px:O.px*file,at:Date.now()-6e4,b:Date.now()-6e4,src:'live'};W.at=new Date(at0-1e3*++nn).toISOString();if(cr&&c)for(const i of [c.length-1,c.length-2])c[i]=O.px*file};
  // 8: the start price is the price the list shows
  set(1,1);const a=all();see('8 start price');if(Math.abs(a[0]/pxNow(t)-1)>1e-9)hit('8 start price',t,'',100*Math.abs(a[0]/pxNow(t)-1),`start ${a[0]}, list ${pxNow(t)}`);for(const go of [1.01,.99]){set(go,go);const m=all(),k=Math.abs(Math.log(m[0]/a[0]));if(k>.005)a[1].forEach((r,j)=>r.forEach((v,i)=>{const z=m[1][j][i];if(!v||!z)return;see('7 a 1% move');const d=Math.abs(Math.log(z/v))/k;if(d>2.1)hit('7 a 1% move',t,TFS[j],d,`${go}: ${v} to ${z}`)}))}
  set(1.001,1);const u=all();set(.9992,1);const w=all();a[1].forEach((r,j)=>r.forEach((v,i)=>{if(!v)return;see('8 start price');const x=u[1][j][i],y=w[1][j][i];if(Math.abs(x/y-1)>1e-6)hit('8 start price',t,TFS[j],100*Math.abs(x/y-1),`two phones: ${x} and ${y}`)}));
  if(c0)c0.forEach((v,i)=>c[i]=v);if(px0==null)delete window.PXL[t];else window.PXL[t]=px0;if(pt0==null)delete window.PXT[t];else window.PXT[t]=pt0;if(ps0==null)delete window.PX5[t];else window.PX5[t]=ps0;W.at=at1}
 return {o,L}};
const r=await p.evaluate(s=>window.__ev('('+s+')')(),run.toString()).catch(e=>({err:String(e).slice(0,400)}));
if(r.err){console.log('FAIL the check did not run',r.err);await b.close();process.exit(1)}
const NEED=['1 direction','2 dates','3 one date, one price','4 usual move','5 R1 / S1','6 order','7 a 1% move','8 start price','9 empty or impossible','10 range'];
// limit 5 is a quarter of the usual move; two charts with different lines and a turn at the same hour can ask for more: allowed in 1 of 1,000 prices, never past half of the usual move
{const q=r.o.quart||[],v=r.L['5 R1 / S1'];if(v&&q.length>r.o.prices/1000)v.bad.push(...q)}
{const q=r.o.outr||[],v=r.L['10 range'];if(v&&q.length>r.o.rg/1000)v.bad.push(...q);console.log(`shown, no limit: ${q.length} of ${r.o.rg||0} prices stand outside the 3 in 4 range of their date, ${r.o.norg||0} dates have no such range`)}
for(const k of NEED){const v=r.L[k]||{n:0,bad:[]},w=[];for(const z of v.bad.sort((a,b)=>b[2]-a[2]))if(!w.some(q=>q[0]===z[0])&&w.length<5)w.push(z);const good=v.n>0&&!v.bad.length;good?P++:F++;console.log(`${good?'ok  ':'FAIL'} ${k}: ${v.bad.length} of ${v.n} over the limit${v.n?'':' (nothing was checked)'}`);w.forEach(z=>console.log('      ',z.join(' | ')))}
const o=r.o;console.log(`shown, no limit: ${o.past1} prices are a little past their own R1 / S1 (a line stood within a quarter of the usual move in ${o.near} cases; ${(o.quart||[]).length} others went between a quarter and a half of the usual move past it); Momentum goes against the price line in ${o.mom} of ${o.momN} charts (limit after the owner's decision); without a price file ${o.pre||0} names start from a newer pre-market candle than the list shows`);
if(errs.length){F++;console.log('FAIL page errors',errs.slice(0,3).join(' | '))}if(o.names<5||o.prices<200){F++;console.log('FAIL too little was checked')}
const at=wolfData('trade/data/elc.json').at,DS=`${process.env.WOLF_FIX||/fix/i.test(process.env.WOLF_TEST_DATA||'fixture')||o.names<200?'INVENTED or small set':'real'} of ${at} (${process.env.WOLF_TEST_DATA||'fixture'})`;console.log(`cross check: ${P} passed, ${F} failed | data ${DS}: ${o.names} names, ${o.charts} charts, ${o.prices} prices, no start price or history: ${o.none.length} (${o.none.slice(0,6)})`);await b.close();process.exit(F?1:0)})()
