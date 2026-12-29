// Today hub (22 Dec 2026): right part of day, every line has source+age, old/missing data is named, no invented numbers.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2],'utf8');const b=await chromium.launch();const errs=[];
async function at(iso,mut){const ctx=await b.newContext({viewport:{width:390,height:1800},serviceWorkers:'block'});await ctx.clock.install({time:Date.parse(iso)});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 if(mut)await p.route(/data\/econ\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(mut)}));
 await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_wtest','0')});
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(3500);
 if(await p.locator('#dayHub').count())return 'the brief is still on Trade';await p.evaluate(()=>{localStorage.setItem('wt_brief','1');go('news')});await p.waitForTimeout(2000);   // 28 Dec 2026: the brief stands on News
 const t=await p.evaluate(()=>{const e=document.getElementById('dayHub');return e?e.innerText.replace(/\s+/g,' '):null});await ctx.close();return t}
const c={pre:'2026-12-17T10:00:00Z',open:'2026-12-17T15:00:00Z',close:'2026-12-17T22:00:00Z',morning:'2026-12-18T02:00:00Z',prep:'2026-12-19T12:00:00Z'},lab={pre:'Pre-market watch',open:'Market open',close:'End of day review',morning:'Morning brief',prep:'Market closed: prepare'};
for(const k in c){const t=await at(c[k]);ok(!!t,k+' hub exists');if(!t)continue;
 ok(t.includes(lab[k]),k+' phase title: '+t.slice(0,80));
 ok(!/undefined|NaN|null/.test(t),k+' no undefined/NaN: '+t.slice(0,300));
 ok(/ · (just now|\d+ (min|h|days) ago|time unknown|future timestamp)/.test(t)||/not loaded/.test(t),k+' source and age shown');
 ok(/No forecast here/.test(t),k+' says no forecast');
 // the snapshot is from 17 Dec: at 19 Dec it must be called old, never fresh
 if(k==='prep')ok(/old data/.test(t),'weekend: 17 Dec data marked old: '+t.slice(0,400));
 if(k==='open')ok(/Moving now|Market open/.test(t),'open: movers shown');}
// "Where WOLF was wrong": numbers equal the unedited journal, small, opens a list
{const J=JSON.parse(fs.readFileSync((process.env.WOLF_TEST_DATA||'/tmp/snap')+'/trade/data/journal.json','utf8')).closed,won=J.filter(q=>q.r>0).length;
 // judge 23 Dec 2026 (480 here, 481 in Review): the row counts the one record of every finished live signal = journal + closed model trades + closed WOLF Trend trades
 const TDd=(process.env.WOLF_TEST_DATA||'/tmp/snap')+'/trade/data/',rd=f=>{try{return JSON.parse(fs.readFileSync(TDd+f,'utf8'))}catch(e){return {}}};
 const seen=new Set(),J1=J.filter(q=>{const k=q.t+'|'+q.at+'|'+String(q.tf).replace(/b$/,'');return typeof q.r==='number'&&!seen.has(k)&&seen.add(k)}),won1=J1.filter(q=>q.r>0).length;   // 25 Dec 2026: two versions of one rule at the same moment are one signal
 const all=J1.map(q=>+q.r).concat((rd('models.json').trades||[]).filter(t=>t.status==='closed'&&t.r!=null).map(t=>+t.r),(rd('m4.json').closed||[]).filter(x=>!x.past&&typeof x.r==='number').map(x=>+x.r)),w2=all.filter(r=>r>0).length;
 const tt=await at(c.close),m=/(\d+) of (\d+) finished signals ended in profit/.exec(tt||'')||[];ok(/Where WOLF was wrong/.test(tt)&&+m[2]>=J1.length&&+m[2]<=all.length&&+m[1]>=won1&&+m[1]<=w2,'miss row states the numbers of the one record (journal '+won+' of '+J.length+', all loaded '+w2+' of '+all.length+'): '+m[0]);
 ok(/30-minute rule \(Scalp\)\. It sends no alerts since 10 Dec/.test(tt),'miss row is honest about the paused rule')}
// calendar list ending: no future events -> says so
const t2=await at(c.open,{at:'2026-12-17T13:32:34Z',ev:[{d:'2026-01-28',n:'Fed rate decision (FOMC)',tm:'20:00 Oslo'}]});ok(/none in the list/.test(t2||''),'empty calendar is named, not hidden: '+(t2||'').slice(0,200));
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`today: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
