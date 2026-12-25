// Wave forecast chart (owner, 25 Dec 2026): one set of dates. Its turn marks stand on the same candles as in the Momentum chart, its growth / decline
// dates are those of the Growth & Decline sequence, the wave fills the time axis and starts at today's value. Every timeframe of the coins and every 6th other symbol (ALL=1: every symbol, about 5 minutes).
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:390,height:844},serviceWorkers:'block'}),errs=[];p.on('pageerror',e=>errs.push(e.message));
// the open symbol and the chart register live inside the page's own block: this copy of the page opens them for the test
const html=require('fs').readFileSync(process.argv[2]||WOLF_INDEX,'utf8').replace('window.__wt={','window.__wt={CHX,get wfDay(){return wfDay},set cur(v){cur=v},');await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:html,contentType:'text/html'}));
await p.addInitScript(()=>{localStorage.setItem('wt_inst','1');localStorage.setItem('wt_lvl','pro')});await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1500);
const r=await p.evaluate(async all=>{const CHX=__wt.CHX,wfDay=__wt.wfDay,o={charts:0,noCycle:0,noDate:0,bad:[]},el=document.createElement('div');
 const marks=(h,t,sel)=>{el.innerHTML=h;const c=CHX[el.querySelector('svg[data-cx]').dataset.cx];return [c,[...el.querySelectorAll(`path[fill="none"][stroke="${t}"]`)].filter(q=>/z$/.test(q.getAttribute('d'))).map(q=>Math.round((parseFloat(q.getAttribute('d').slice(1))-c.X0)/c.dx)).join()]};
 for(const t of Object.keys(__wt.D.items).filter((t,i)=>all||i%6===0||kind(t)==='crypto')){try{await ensureCh(t)}catch(e){continue}__wt.cur=t;const tf=__wt.D.items[t].tf||{};
  for(const f of Object.keys(tf)){const x=tf[f];if(!x.vh||x.vh.length<10||!x.tm)continue;const say=m=>o.bad.push(t+' '+f+': '+m);if(!x.fmm||!x.fmm.f){o.noCycle++;continue}o.charts++;
   const A=bigChart(x,f),B=momFcChart(x,f);if(/NaN|undefined/.test(B))say('NaN in the drawing');
   for(const c of ['var(--up)','var(--dn)']){const [ca,a]=marks(A,c),[cb,d]=marks(B,c);if(a!==d)say('turns differ from the Momentum chart '+c+' '+a+' / '+d);if(ca.NT!==cb.NT||ca.n!==cb.n)say('time axis differs from the Momentum chart')}
   const cx=CHX[el.querySelector('svg').dataset.cx],FN=cx.NT-cx.n,cr=kind(t)==='crypto';
   const want=gdSeq(x.fmp).slice(0,4).filter(e=>e[1]<=FN).map(e=>[e[0],gdTime(x,f,cr,e[1]-1)]).filter(e=>e[1]||!++o.noDate).map(e=>(e[0]==='G'?'▲':'▼')+' '+wfDay(e[1],f)).sort().join('|'),got=[...el.querySelectorAll('text')].map(q=>q.textContent).filter(q=>/^[▲▼] /.test(q)).sort().join('|');if(want!==got)say('dates '+got+' instead of '+want);
   const pt=[...el.querySelectorAll('polyline[stroke-dasharray="5 4"]')].map(q=>q.getAttribute('points').split(' ').map(z=>z.split(',').map(Number))),last=pt[pt.length-1].pop(),y0=pt[0][0],line=el.querySelector('polyline[stroke="var(--warn)"]').getAttribute('points').split(' ').pop().split(',').map(Number);
   if(last[0]<cx.X0+cx.dx*(cx.NT-1)-1)say('the wave stops before the end of the axis');if(Math.abs(y0[1]-line[1])>.2)say('the wave does not start at today')}}
 return o},!!process.env.ALL);
console.log(`wave forecast: ${r.charts} charts checked, ${r.noCycle} without a cycle, ${r.noDate} phases without a known session time, ${r.bad.length} faults, page errors ${errs.length}`);[...r.bad.slice(0,12),...errs].forEach(m=>console.log('FAIL',m));await b.close();process.exit(!r.charts||r.bad.length||errs.length?1:0)})()
