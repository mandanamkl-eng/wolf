// Desk ledger (record by rule): every number in the sheet is recomputed here from journal.json.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2],'utf8'),shot=process.argv[3];const J=wolfData('trade/data/journal.json');const b=await chromium.launch();const errs=[];
async function at(mut){const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',colorScheme:'dark'});await ctx.clock.install({time:Date.parse('2026-12-17T22:00:00Z')});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 if(mut)await p.route(/data\/journal\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(mut)}));
 await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();for(const [k,v] of [['wt_gd','0'],['wt_welcomed','1'],['wt_guest','1'],['wt_inst','1'],['wt_wtest','0'],['wt_look','dark'],['wt_lvl','pro']])localStorage.setItem(k,v)});
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(3500);return {ctx,p}}
const open=async p=>{await p.locator('#pmem [data-ledger]').click();await p.waitForTimeout(400);return p.evaluate(()=>{const s=document.getElementById('sheet');return s&&{all:s.innerText.replace(/\s+/g,' '),rules:Object.fromEntries([...s.querySelectorAll('[data-rule]')].map(e=>[e.dataset.rule,{t:e.innerText.replace(/\s+/g,' '),rows:[...e.querySelectorAll('tr')].slice(1).map(r=>[...r.cells].map(c=>c.textContent.trim()))}])),wide:s.firstElementChild.scrollWidth>s.firstElementChild.clientWidth}})};
const sg=v=>(v>=0?'+':'−')+Math.abs(v).toFixed(2)+'%',has=(q,k)=>q.tf===k||(q.also||[]).includes(k);
// two versions of one rule at the same moment are one signal: one row in the totals, counted under both rules
const once=a=>{const m={};for(const q of a){const k=q.t+'|'+q.at+'|'+q.tf.replace(/b$/,'');m[k]=m[k]&&m[k].tf!==q.tf?{...(/b$/.test(m[k].tf)?q:m[k]),also:['30m','30mb','4h','4hb'].filter(x=>(x===q.tf||x===m[k].tf)&&/b$/.test(x))}:m[k]||q}return Object.values(m)};
function check(S,J,lab){const c=once(J.closed.filter(q=>typeof q.r==='number'&&q.out)),op=once(Object.values(J.open||{})),keys=[...new Set([...c,...op].flatMap(q=>[q.tf,...(q.also||[])]))];
 ok(Object.keys(S.rules).sort().join()===keys.sort().join(),lab+' one block per rule '+Object.keys(S.rules));
 for(const k of keys){const a=c.filter(q=>has(q,k)),o=op.filter(q=>has(q,k)),R=S.rules[k]||{t:'',rows:[]},n=a.length,w=a.filter(q=>q.r>0).length;
  if(n>=30){ok(R.t.includes(`${w} of ${n} ended in profit (${Math.round(100*w/n)}%)`)&&R.t.includes('average '+sg(a.reduce((s,q)=>s+q.r,0)/n))&&R.t.includes('worst '+sg(Math.min(...a.map(q=>q.r)))),lab+' '+k+' totals: '+R.t)}
  else ok(/too few to judge|no record yet/i.test(R.t)&&!/average [+−]|ended in profit \(/.test(R.t)&&(n?R.t.includes(`${n} finished, ${w} in profit`):R.t.includes('No finished signal')),lab+' '+k+' small group not judged: '+R.t);
  const want=[['sell','Sell signal'],['time','Time limit'],['stop','Stop']].map(([y,l])=>{const g=a.filter(q=>q.why===y);return g.length?[l,String(g.length),String(g.filter(q=>q.r>0).length),g.length>=30?sg(g.reduce((s,q)=>s+q.r,0)/g.length):'too few']:null}).filter(Boolean);
  ok(JSON.stringify(R.rows)===JSON.stringify(want),lab+' '+k+' exit rows '+JSON.stringify(R.rows)+' want '+JSON.stringify(want));
  if(o.length)ok(R.t.includes(`${o.length} still open, ${o.filter(q=>q.pnl<0).length} of them below entry`),lab+' '+k+' open: '+R.t)}
 const small=op.filter(q=>c.filter(x=>has(x,q.tf)).length<30).length;if(op.length)ok(S.all.includes(`${small} of ${op.length} open signals`),lab+' headline '+small+'/'+op.length);
 const tw=c.filter(q=>(q.also||[]).length).length;ok(S.all.includes(`${c.length} finished signals`+(tw?` (${tw} came from two versions`:'')),lab+' totals line '+c.length+'/'+tw);
 ok(!/undefined|NaN|null/.test(S.all),lab+' no undefined/NaN');ok(!S.wide,lab+' no sideways scroll at 390')}
ok(J.closed.every(q=>Math.abs(q.r-((q.opx/q.px-1)*100-0.2))<0.02),'journal r is price change minus 0.2% cost (the sheet says so)');
{const {ctx,p}=await at();const S=await open(p);ok(!!S,'sheet opens from the ledger');if(S){check(S,J,'snapshot');if(shot){await p.screenshot({path:shot});await p.evaluate(()=>{const d=document.querySelector('#sheet>div');d.scrollTop=d.scrollHeight});await p.screenshot({path:shot.replace('.png','-bottom.png')})}
  await p.locator('#lgX').click();ok(await p.locator('#sheet').count()===0,'Close closes')}await ctx.close()}
// made-up journal: twin rows share one trade, a rule with open signals and no result, an unknown exit must not crash
{const mk=(i,tf,r,why,x)=>Object.assign({t:'T'+i,tf,at:'2026-12-05 10:00',out:'2026-12-08 10:00',px:100,opx:100+r+.2,r,why},x);
 const M={start:'2026-12-04 12:00',at:'2026-12-17T20:00:00Z',closed:[...Array(31)].map((_,i)=>mk(i,'4h',i%3?1.5:-2,i%4?'sell':'time',i<6?{also:['4hb']}:{})),open:{a:{t:'X',tf:'8h',at:'2026-12-16 10:00',pnl:-1},b:{t:'Y',tf:'4h',at:'2026-12-16 10:00',pnl:2}}};
 const {ctx,p}=await at(M);const S=await open(p);ok(!!S,'made-up: sheet opens');if(S)check(S,M,'made-up');await ctx.close()}
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`desk ledger: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
