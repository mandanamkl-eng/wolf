// How many symbols show a contradiction between 15m, 1h, 4h, 1d, 1w?  WOLF_TEST_DATA=<today's data> node -r ./_offline.js tf_agree.js ../../index.html
const {chromium}=require('playwright');const fs=require('fs');(async()=>{const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8'),b=await chromium.launch(),ctx=await b.newContext({serviceWorkers:'block'}),p=await ctx.newPage();
const T0=Date.parse(wolfData('trade/data/elc.json').at)+18e4;await wolfReady(p,{px:{},clock:true,elc:false,T0});await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1')});await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1500);
const r=await p.evaluate(async()=>{const F=['15m','1h','4h','1d','1w'],day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Oslo'}),o={symbols:0,coins:0,rows:0,marked:0,own:[],same:[],cross:[],skipped:[]};
 for(const t of Object.keys(__wt.D.items)){const it=__wt.D.items[t];try{await ensureCh(t)}catch(e){}const cr=kind(t)==='crypto',O=turnO(t,it,cr);if(!O||!daySize(it,cr)){o.skipped.push(t);continue}o.symbols++;if(cr)o.coins++;const A=[];
  for(const f of F){const x=it.tf[f];if(!x||!(x.fmp||{}).f)continue;const Q=gdSeq(x.fmp).slice(0,4).map(([k,n])=>({grow:k==='G',d:gdTime(x,f,cr,n-1)})).filter(q=>q.d),Y=turnPath(t,it,cr,Q,f);Y.forEach((v,i)=>{if(!v)return;const g=Q[i].grow,pv=i&&Y[i-1]?Y[i-1].px:O.px;A.push({f,i,g,px:v.px,pv,mix:!!v.mix,m:v.e,k:['1d','1w'].includes(f)?day.format(Q[i].d):Q[i].d.getTime()})})}
  o.rows+=A.length;o.marked+=A.filter(r=>r.mix).length;
  if(A.some(r=>!r.mix&&(r.g?r.px>=r.pv:r.px<=r.pv)))o.own.push(t);
  if(A.some(r=>A.some(c=>c.k===r.k&&Math.abs(c.px/r.px-1)>5e-4)))o.same.push(t);
  if(A.some(r=>{if(r.mix)return false;const nx=A.find(q=>q.f===r.f&&q.i===r.i+1);return A.some(c=>F.indexOf(c.f)>F.indexOf(r.f)&&(r.i===0&&c.m<r.m&&(r.g?c.px>O.px*1.0015:c.px<O.px/1.0015)||nx&&c.m>r.m&&c.m<nx.m&&(r.g?c.px<r.px/1.0015:c.px>r.px*1.0015)))}))o.cross.push(t)}
 return o});
const any=new Set([...r.own,...r.same,...r.cross]);console.log(JSON.stringify({symbols:r.symbols,coins:r.coins,rows:r.rows,rows_marked:r.marked,symbols_with_a_contradiction:any.size,price_against_own_label:r.own.length,same_time_two_prices:r.same.length,longer_timeframe_other_side_unmarked:r.cross.length,examples:[...any].slice(0,8),skipped:r.skipped}));await b.close()})();
