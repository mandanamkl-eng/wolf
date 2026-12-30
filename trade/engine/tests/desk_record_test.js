// Home records: Prediction memory and Review agree (costs taken off once), Restraint counts real added trades only.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2],'utf8');const b=await chromium.launch();const errs=[];
async function open(iso,store,tz){const ctx=await b.newContext({viewport:{width:390,height:1800},serviceWorkers:'block',timezoneId:tz||'Europe/Oslo'});await ctx.clock.install({time:Date.parse(iso)});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 await p.addInitScript(s=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_wtest','0');for(const k in s)localStorage.setItem(k,s[k])},store||{});
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(3000);return {p,ctx}}
const card=p=>p.evaluate(()=>{const h=rjCard(),w=document.createElement('div');w.innerHTML=h;const e=w.firstElementChild;return {hid:e.hidden,n:(e.querySelector('.rjB b')||{}).textContent,t:e.textContent,tr:[...e.querySelectorAll('.rjC i.tr')].map(i=>i.title.slice(0,10)),cells:[...e.querySelectorAll('.rjC i')].map(i=>i.title.slice(0,10))}});
const set=(p,o)=>p.evaluate(o=>{const P_=__wt.POS;for(const k in P_)delete P_[k];Object.assign(P_,o)},o);
const T='2026-12-17T21:10:00Z',ms=s=>Date.parse(s);
// ---- memory and review
{const {p,ctx}=await open(T);const J=JSON.parse(fs.readFileSync((process.env.WOLF_TEST_DATA||'/tmp/snap')+'/trade/data/journal.json','utf8')).closed;
 const r=await p.evaluate(async()=>{const s=perfStats([{r:0.1,why:'rule',d:'2026-12-10'}]);return {one:[s.win,+s.avg.toFixed(2)],mem:memCard()}});
 ok(r.one[0]===100&&r.one[1]===0.1,'a recorded +0.1% stays +0.1% and a win (costs are not taken off twice) '+r.one);
 // judge 23 Dec 2026: this card said 480 signals and Review said 481. Every count now reads the one list of all finished live signals (journal + models + WOLF Trend).
 const R=await p.evaluate(()=>__wt.recAll().map(q=>q.r)),won=R.filter(x=>x>0).length,avg=R.reduce((s,x)=>s+x,0)/R.length,sg=(avg>=0?'+':'−')+Math.abs(avg).toFixed(1)+'%';
 const J1=new Set(J.filter(q=>typeof q.r==='number').map(q=>q.t+'|'+q.at+'|'+String(q.tf).replace(/b$/,''))).size; // two versions of one rule at the same moment are one signal
 ok(R.length>=J1&&J.every(q=>typeof q.r!=='number'||R.includes(+q.r)),'the one record holds every journal signal, each once | '+R.length+' vs journal '+J1+' of '+J.length);
 ok(r.mem.includes(Math.round(100*won/R.length)+'% of '+R.length+' finished WOLF signals')&&r.mem.includes(sg)&&!/older WOLF signals/.test(r.mem),'memory shows the numbers of the one record | '+r.mem.replace(/<[^>]+>/g,' ').slice(-330,-150));
 const m=await p.evaluate(()=>{const e=document.querySelector('.mdRvW');return e?e.textContent:''});
 const M=JSON.parse(fs.readFileSync((process.env.WOLF_TEST_DATA||'/tmp/snap')+'/trade/data/models.json','utf8')).trades.filter(t=>t.status==='closed'&&t.r!=null),seen=new Set(),J2=J.filter(q=>{const k=q.t+'|'+q.at+'|'+String(q.tf).replace(/b$/,'');return !seen.has(k)&&seen.add(k)}),all=[...J2,...M],w=all.filter(q=>q.r>0).length,a=all.reduce((s,q)=>s+q.r,0)/all.length;
 const x=/(\d+) closed signals[^:]*:.*?(\d+)% closed in profit · average ([+−]?[\d.]+)%/.exec(m);
 ok(x&&+x[1]===all.length&&+x[2]===Math.round(100*w/all.length)&&x[3].replace('−','-')===a.toFixed(1),'review equals the records '+(x&&x.slice(1))+' vs '+[all.length,Math.round(100*w/all.length),a.toFixed(1)]);
 const pk=await p.evaluate(()=>{const e=document.getElementById('pack');return e?e.textContent:''});ok(/Groups and breadth( as built |: )/.test(pk),'pack says what its figures stand on: '+pk.slice(-160));await ctx.close()}
// ---- restraint
{const {p,ctx}=await open(T,{wt_rj:'',wt_pos:JSON.stringify({'own|OLD|1':{own:1,t:'OLD',px:1,ts:ms('2026-12-01T10:00:00Z')}})});
 let c=await card(p);ok(c.n==='0'&&!c.tr.length,'first visit: existing trades are the baseline '+JSON.stringify([c.n,c.tr]));
 const A={px:1,ts:ms('2026-12-17T21:00:00Z')};await set(p,{'AAA|4h|x':A});c=await card(p);ok(c.n==='0'&&c.tr.join()==='2026-12-17','added today');
 await ctx.clock.setSystemTime(ms('2026-12-20T10:00:00Z'));await set(p,{});c=await card(p);ok(c.n==='3'&&c.tr.join()==='2026-12-17','sold: the day stays, count goes on '+c.n);
 await set(p,{'AAA|4h|x':A});c=await card(p);ok(c.n==='3'&&c.tr.length===1,'removed then restored (undo) is not a new trade '+c.n);
 await set(p,{'AAA|4h|x':{px:2,ts:ms('2026-12-20T09:00:00Z')}});c=await card(p);ok(c.n==='0'&&c.tr.length===2,'bought again later is new '+c.n);
 await set(p,{'BBB|4h|y':{px:1,ts:ms('2026-12-21T22:30:00Z')}});await ctx.clock.setSystemTime(ms('2026-12-21T23:30:00Z'));c=await card(p);ok(c.n==='1'&&c.tr.includes('2026-12-21'),'logged 23:30 Oslo, seen after midnight: counts on the 21st '+JSON.stringify([c.n,c.tr]));
 await ctx.clock.setSystemTime(ms('2026-12-10T10:00:00Z'));c=await card(p);ok(c.n==='—'&&/check the clock/.test(c.t),'clock set back is named '+c.n);
 await ctx.clock.setSystemTime(ms('2026-12-24T10:00:00Z'));c=await card(p);ok(c.n==='3','clock corrected: the record is unchanged '+c.n);
 // midnight with the app left open
 await ctx.clock.setSystemTime(ms('2026-12-24T22:59:30Z'));await p.evaluate(()=>{const e=document.getElementById('rjrn');if(e)e.outerHTML=rjCard()});await ctx.clock.runFor(150000);
 const d=await p.evaluate(()=>{const e=document.getElementById('rjrn');return e&&e.querySelector('.rjB b').textContent});ok(d==='4','open app rolls over at midnight '+d);
 await ctx.clock.setSystemTime(ms('2027-04-02T10:00:00Z'));c=await card(p);ok(new Set(c.cells).size===14&&c.cells.includes('2027-03-28'),'14 different days across the spring clock change');
 for(const bad of ['{','null','5','"abc"','[]','{"days":5}','{"start":"zzz","days":{}}','{"start":"2026-12-01","keys":5,"days":{"2026-12-02":null}}']){
  await p.evaluate(v=>localStorage.setItem('wt_rj',v),bad);const x=await card(p),y=await card(p);ok(!x.hid&&/^\d+$/.test(x.n)&&x.n===y.n&&!/NaN|undefined/.test(x.t),'corrupt '+bad+' -> '+JSON.stringify([x.hid,x.n]))}
 // record written by the earlier version: its trades are not counted again
 await set(p,{'CCC':{px:1,ts:ms('2027-03-20T10:00:00Z')}});await p.evaluate(()=>localStorage.setItem('wt_rj',JSON.stringify({start:'2027-03-01',keys:['CCC'],days:{}})));c=await card(p);ok(c.n==='32'&&!c.tr.length,'upgrade keeps the count '+c.n);
 await ctx.close()}
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`desk record: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
