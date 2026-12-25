// Wave forecast chart (owner + judge, 25 Dec 2026): one chart, one story. Its labels are the rows of the Growth & Decline card (date, price, name), the line passes through them,
// it falls into every growth start and rises out of it (decline start the other way), and every band has the colour of the line inside it.
// Every timeframe of the coins and every 6th other symbol (ALL=1: every symbol, some minutes).
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:390,height:844},serviceWorkers:'block'}),errs=[];p.on('pageerror',e=>errs.push(e.message));
// the open symbol and the chart register live inside the page's own block: this copy of the page opens them for the test
const html=require('fs').readFileSync(process.argv[2]||WOLF_INDEX,'utf8').replace('window.__wt={','window.__wt={KIND,turnRows,fmtP,get wfDay(){return wfDay},set cur(v){cur=v},');await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:html,contentType:'text/html'}));
await wolfReady(p,{px:{},clock:true,elc:false,T0:Date.parse(wolfData('trade/data/elc.json').at)+18e4});   // the clock of the data, so that the prices are fresh
await p.addInitScript(()=>{localStorage.setItem('wt_inst','1');localStorage.setItem('wt_lvl','pro')});await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1500);
const r=await p.evaluate(async all=>{const {wfDay,KIND,turnRows,fmtP}=__wt,o={charts:0,legs:0,turns:0,named:0,none:0,bad:[]},el=document.createElement('div');
 for(const t of Object.keys(__wt.D.items).filter((t,i)=>all||i%6===0||kind(t)==='crypto')){try{await ensureCh(t)}catch(e){continue}__wt.cur=t;const it=__wt.D.items[t],tf=it.tf||{},cr=kind(t)==='crypto';
  for(const f of Object.keys(tf)){const x=tf[f];if(!x.pc||x.pc.length<10||!x.tm)continue;const say=m=>o.bad.push(t+' '+f+': '+m),h=momFcChart(x,f);if(/NaN|undefined|Infinity/.test(h)){say('NaN in the drawing');continue}el.innerHTML=h;
   const rows=turnRows(x,f,cr),Y=turnPath(t,it,cr,rows,f),want=rows.map((q,i)=>Y[i]&&{k:Y[i].kind,d:wfDay(q.d,f),p:fmtP(Y[i].px)}).filter(Boolean),tx=[...el.querySelectorAll('text[data-turn]')];
   if(!want.length){o.none++;if(tx.length||el.querySelector('rect[data-leg]'))say('drawn ahead without a price in the card');continue}o.charts++;
   const got=tx.map(e=>e.dataset.turn+' '+e.firstChild.data.slice(2)+' '+e.dataset.px),w=want.map(q=>q.k+' '+q.d+' '+q.p);if(got.join('|')!==w.join('|'))say('labels '+got.join('|')+' but the card says '+w.join('|'));
   const L=[...el.querySelectorAll('polyline[stroke-dasharray="5 4"]')].map(q=>{const z=q.getAttribute('points').split(' ').map(a=>a.split(',').map(Number));return {a:z[0],b:z[z.length-1]}}),B=[...el.querySelectorAll('rect[data-leg]')].map(q=>({s:+q.dataset.leg,x:+q.getAttribute('x'),w:+q.getAttribute('width')}));o.legs+=L.length;
   if(L.length!==B.length)say('bands and line steps differ in number');
   L.forEach((l,i)=>{const d=l.a[1]-l.b[1],b=B[i];if(b&&Math.abs(d)>.3&&Math.sign(d)!==b.s)say(`band ${i} is ${b.s} but the line goes ${d}`);if(b&&(Math.abs(b.x-l.a[0])>.2||Math.abs(b.x+b.w-l.b[0])>.3))say('band '+i+' is not under its step');if(i&&(Math.abs(L[i-1].b[1]-l.a[1])>.15||Math.abs(L[i-1].b[0]-l.a[0])>.15))say('the line is broken at step '+i)});
   const X=[...el.querySelectorAll('line[stroke-dasharray="3 3"][opacity]')].map(q=>+q.getAttribute('x1'));
   want.forEach((q,i)=>{const a=L.find(l=>Math.abs(l.b[0]-X[i])<.2),b=L.find(l=>Math.abs(l.a[0]-X[i])<.2);if(!a)return say('no line reaches '+q.d);const into=a.a[1]-a.b[1],out=b?b.a[1]-b.b[1]:0,up=KIND[q.k][2];
    if(q.k==='g'||q.k==='d'){o.turns++;const g=q.k==='g'?1:-1;if(g*into>.15||g*out<-.15)say(`${q.k} on ${q.d}: the line goes ${into} in and ${out} out`)}else{o.named++;if(b&&up!=null&&(up?1:-1)*out<-.15)say(`${q.k} on ${q.d}: the line goes ${out} after it`)}});
   if(Math.max(...L.map(l=>l.b[0]))<262)say('the line ends early, at '+Math.max(...L.map(l=>l.b[0])))}}
 return o},!!process.env.ALL);
console.log(`wave forecast: ${r.charts} charts, ${r.legs} steps, ${r.turns} turns, ${r.named} pauses and bounces, ${r.none} without a price ahead, ${r.bad.length} faults, page errors ${errs.length}`);[...r.bad.slice(0,12),...errs].forEach(m=>console.log('FAIL',m));await b.close();process.exit(!r.charts||r.bad.length||errs.length?1:0)})()
