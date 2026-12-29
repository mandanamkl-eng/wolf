// Practice account + coach (owner 17 Dec 2026): a READY BUY is taken with virtual $1,000 (+0.1% cost) and closed at the stop;
// the coach waits for 10 of your own closed trades and then compares late entries with on-time entries.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const T0=Date.parse('2026-12-17T14:50:00Z');   // fixed clock: a Thursday, US market open
const errs=[];
const ctx=await b.newContext({viewport:{width:390,height:1400},serviceWorkers:'block'});
await ctx.clock.install({time:T0});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.route(/data\/m4\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({open:{ZZR:{kind:'stocks',sig_d:'2026-12-16',px:100,stop:95,tg:105}},closed:[],wk:{},intense:{open:null},start:'2026-12-16',mkt:{ok:true},view:{}})}));
await p.route(/data\/elc\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({at:new Date(T0-600e3).toISOString(),n:0,items:wolfSrc(['ZZR'],{ZZR:100},T0)})}));   // the second price source a BUY needs since 22 Dec
await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(3000);
ok(await p.evaluate(()=>!!document.getElementById('prac')),'practice & coach card on the Trade page');
const r=await p.evaluate(()=>{__wt.D.at=new Date(Date.now()-60e3).toISOString();   /* review 9200 item 4: a scan dated after the fixed test clock counts as 'future', so date it 1 min ago */localStorage.removeItem('wt_prac');pracStart();const m=document.getElementById('mtc')||document.body;const s=document.createElement('span');s.dataset.opill=JSON.stringify(['ZZR','ZZR|m4|2026-12-16',100,105]);m.appendChild(s);
  pxTake('ZZR',100,Date.now(),'yh');window.PXL.ZZR=100;let q=pracTick();const o=q.open['ZZR|m4|2026-12-16'];const a=o?[o.px,o.amt]:null;
  {const P=JSON.parse(localStorage.getItem('wt_prac'));P.open['ZZR|m4|2026-12-16'].stop=95;localStorage.setItem('wt_prac',JSON.stringify(P))}pxTake('ZZR',90,Date.now()+1,'yh');window.PXL.ZZR=90;q=pracTick();const c=q.closed[0];return {a,open:q.open['ZZR|m4|2026-12-16']?1:0,c,again:(pracTick().open['ZZR|m4|2026-12-16']?1:0)}});
ok(r.a&&Math.abs(r.a[0]-100.1)<1e-6&&r.a[1]===1000,'READY idea taken at live price + 0.1% with $1,000: '+JSON.stringify(r.a));
ok(r.open===0&&r.c&&r.c.why==='stop'&&r.c.r<-10,'closed at the stop with cost: '+JSON.stringify(r.c));
ok(r.again===0,'the same idea is never taken twice');
const c=await p.evaluate(()=>{localStorage.removeItem('wt_cj');let t0=coachTips();const a=[];for(let i=0;i<12;i++){const late=i<6,pid='Z'+i+'|m4|2026-01-0'+(i%9+1);a.push({k:'buy',pid,t:'Z'+i,ts:1,st:late?'OUT':'READY',late,nyh:12});a.push({k:'sell',pid,t:'Z'+i,ts:2,r:late?-2:1.5,days:3,onSig:true})}
  localStorage.setItem('wt_cj',JSON.stringify(a));const t1=coachTips();return {n0:t0.n,need:t0.need,tips:t1.tips}});
ok(c.n0===0&&c.need===10,'coach waits for 10 trades');
ok(c.tips.some(x=>/after the entry window/.test(x)&&/−?-?2\.0%/.test(x.replace('−','-'))),'coach compares late vs on-time entries: '+JSON.stringify(c.tips));
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`practice: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
