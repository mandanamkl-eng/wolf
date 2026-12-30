// Chart release checks (21 Dec 2026): 2h/3h frames built from 1h (vs the 3.1 reference maths), layer toggles, light + dark, MU hold / close reconciliation / fail-closed.
// Run: NODE_PATH=... WOLF_TEST_DATA=<snapshot> node -r ./_offline.js chart_release_test.js ../../index.html   (SHOTS=<dir> saves screenshots)
const pw=require('playwright');const fs=require('fs'),path=require('path');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8')
 /* symbols without candles in the app have no second price source; it is given here. The real check is tested in science_release_test.js */
 .replace('function sourceCheck(t){',"function sourceCheck(t){if(t==='ZZT')return {ok:true,fixture:true};");const SH=process.env.SHOTS;if(SH)fs.mkdirSync(SH,{recursive:true});
const ref=require('./fixture/ref_indicators.js').observedIndicators;   // textbook definitions in other code than the app's (29 Dec 2026: the earlier reference file was outside the repository, so this test could not run anywhere)
const b=await pw.chromium.launch();const J=o=>({contentType:'application/json',body:JSON.stringify(o)});
async function mk(w,h,dark,o={}){const ctx=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block',colorScheme:dark?'dark':'light'});const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
  await wolfReady(p,{px:{},m4:o.m4,clock:true,elc:false});
  await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
  await p.addInitScript(l=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_tfsel',JSON.stringify(['5m','10m','15m','30m','1h','2h','3h','4h','8h','1d','1w','2w','1M']));localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1');localStorage.setItem('wt_look',l)},dark?'dark':'light');
  await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2000);return p}
// 1 aggregation + indicators vs the 3.1 reference
let p=await mk(390,844,true);
const r=await p.evaluate(()=>{const NY=Date.UTC(2026,11,16,14,30)/1000,t=[],o=[],h=[],l=[],c=[],v=[];for(let i=0;i<7;i++){t.push(NY+i*3600);o.push(100+i);h.push(102+i);l.push(99+i);c.push(101+i);v.push(10)}
  const ind={t,o,h,l,c,v};const a2=wcAgg(ind,'2h',false),a3=wcAgg(ind,'3h',false);return {a2:{t:a2.t.length,c:a2.c,v:a2.v,h:a2.h,l:a2.l,o:a2.o},a3:{t:a3.t.length,c:a3.c,v:a3.v}}});
ok(r.a2.t===4&&r.a2.v.join()==='20,20,20,10'&&r.a2.o.join()==='100,102,104,106'&&r.a2.c.join()==='102,104,106,107'&&r.a2.h.join()==='103,105,107,108'&&r.a2.l.join()==='99,101,103,105','2h candles from seven 1h candles (09:30..15:30): 2+2+2+1 | '+JSON.stringify(r.a2));
ok(r.a3.t===3&&r.a3.v.join()==='30,30,10','3h candles: 3+3+1 | '+JSON.stringify(r.a3));
const closes=[];let v0=100;for(let i=0;i<120;i++){v0+=Math.sin(i/3)*1.7+((i*7)%5-2)*0.4;closes.push(+v0.toFixed(2))}
const mine=await p.evaluate(c=>wcObs(c),closes),rf=ref(closes);let md=0,rd=0,sd=0;closes.forEach((_,i)=>{if(rf.rsi[i]!=null)rd=Math.max(rd,Math.abs(rf.rsi[i]-mine.rsi[i]));if(rf.macd[i]!=null)md=Math.max(md,Math.abs(rf.macd[i]-mine.m[i]));if(rf.signal[i]!=null)sd=Math.max(sd,Math.abs(rf.signal[i]-mine.ms[i]))});
ok(rd<1e-9&&md<1e-9&&sd<1e-9,'RSI14 / MACD 12-26-9 / signal equal the Signature 3.1 reference (max diff '+rd+','+md+','+sd+')');
ok(await p.evaluate(()=>{const e=emaS([1,2,3,4,5,6,7,8,9,10],3);return e[1]===null&&Math.abs(e[2]-2)<1e-12&&Math.abs(e[3]-3)<1e-12})&&true,'EMA starts with a simple average and stays empty until enough candles');
// 2 chart frames and layers in light and dark, several widths
for(const [w,h,dark] of [[320,740,true],[390,844,true],[390,844,false],[768,1024,true],[768,1024,false],[1320,900,false]]){const q=await mk(w,h,dark);const tag=w+(dark?' dark':' light');
  await q.evaluate(async()=>{await ensureCh('NVDA');wolfChart('NVDA')});await q.waitForTimeout(1500);
  const has=await q.evaluate(()=>!!document.querySelector('[data-wcf="2h"]')&&!!document.querySelector('[data-wcf="3h"]'));ok(has,tag+': 2h and 3h buttons exist');
  for(const f of ['1h','2h','3h','4h','1d']){await q.evaluate(f=>{const b=document.querySelector('[data-wcf="'+f+'"]');if(b&&!b.disabled)b.click()},f);await q.waitForTimeout(250);
    const s=await q.evaluate(()=>{const sv=document.querySelector('svg[data-wcsvg]');if(!sv)return null;return {n:+sv.dataset.n,rects:sv.querySelectorAll('rect').length,paths:sv.querySelectorAll('path').length,txt:sv.textContent}});
    ok(s&&s.n>=15&&s.rects>20&&s.paths>=1,tag+' '+f+': candles and lines drawn '+(s?s.n+' bars':'none'));
    if(f==='2h'||f==='3h'){ok(/RSI/.test(s.txt)&&/MACD/.test(s.txt),tag+' '+f+': RSI and MACD panels present');ok(/built from 1h candles/.test(await q.locator('#wcBox').innerText()),tag+' '+f+': says the candles are built from 1h and no forecast exists')}}
  await q.evaluate(()=>document.querySelectorAll('.tapB').forEach(d=>d.open=true));await q.waitForTimeout(100);
  {const tx=await q.locator('#wcBox').innerText();ok(/Price against EMA 50/.test(tx)&&!/Timeframes (agree|disagree)/.test(tx)&&/[▲▼◆]/.test(tx)&&/not a forecast/.test(tx),tag+': the EMA trend note has its own name (it is not the price direction), in words and arrows, and says it is not a forecast | '+tx.replace(/\s+/g,' ').match(/Price against EMA 50[^.]*\./));}
  {const vis=await q.evaluate(()=>{const w=innerWidth;return [...document.querySelectorAll('[data-wcf],[data-wcl]')].filter(b=>{const r=b.getBoundingClientRect();return r.right>w+1||r.left<-1}).length});ok(vis===0,tag+': every timeframe and layer button is inside the screen (no hidden ones) '+vis)}
  // layer toggles
  await q.evaluate(()=>document.querySelector('[data-wcf="1h"]').click());await q.waitForTimeout(200);
  const H0=await q.evaluate(()=>+document.querySelector('svg[data-wcsvg]').getAttribute('viewBox').split(' ')[3]);
  for(const k of ['r','m','v','e','s']){await q.evaluate(k=>document.querySelector('[data-wcl="'+k+'"]').click(),k);await q.waitForTimeout(120)}
  const H1=await q.evaluate(()=>+document.querySelector('svg[data-wcsvg]').getAttribute('viewBox').split(' ')[3]),t1=await q.evaluate(()=>document.querySelector('svg[data-wcsvg]').textContent);
  ok(H1<H0&&!/RSI \d|MACD/.test(t1)&&await q.evaluate(()=>document.querySelectorAll('[data-wcl][aria-pressed=false]').length)===5,tag+': all layers can be hidden (height '+H0+' -> '+H1+')');
  await q.reload({waitUntil:'networkidle'});await q.waitForTimeout(1500);await q.evaluate(async()=>{await ensureCh('NVDA');wolfChart('NVDA')});await q.waitForTimeout(1200);
  ok(await q.evaluate(()=>document.querySelectorAll('[data-wcl][aria-pressed=false]').length)===5,tag+': layer choice remembered after reload');
  for(const k of ['r','m','v','e','s'])await q.evaluate(k=>document.querySelector('[data-wcl="'+k+'"]').click(),k);await q.waitForTimeout(150);
  ok(await q.evaluate(()=>document.querySelectorAll('[data-wcl][aria-pressed=true]').length)===5,tag+': all layers back on');
  await q.evaluate(()=>document.querySelector('[data-wcf="2h"]').click());await q.waitForTimeout(300);
  if(SH)await (await q.$('#wcBox')).screenshot({path:SH+'/chart-2h-'+w+(dark?'-dark':'-light')+'.png'});
  // contrast of chart text/lines against the chart background (>= 3:1 for graphics, 4.5:1 for text)
  const cr=await q.evaluate(()=>{const cv=document.createElement('canvas');cv.width=cv.height=1;const g=cv.getContext('2d',{willReadFrequently:true});
    const rgb=v=>{g.clearRect(0,0,1,1);g.fillStyle='#000';g.fillStyle=v;g.fillRect(0,0,1,1);const d=g.getImageData(0,0,1,1).data;return [d[0],d[1],d[2]]};
    const lum=c=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*f(c[0])+0.7152*f(c[1])+0.0722*f(c[2])};
    const cs=getComputedStyle(document.getElementById('wcFS')||document.documentElement),B=lum(rgb(cs.getPropertyValue('--bg2').trim()));
    const r=k=>{const L=lum(rgb(cs.getPropertyValue(k).trim()));return (Math.max(L,B)+0.05)/(Math.min(L,B)+0.05)};return {mut:r('--mut'),up:r('--up'),dn:r('--dn'),ice:r('--ice'),dusk:r('--dusk'),ink:r('--ink')}});
  ok(cr.mut>=4.5&&cr.ink>=7&&cr.up>=3&&cr.dn>=3&&cr.ice>=3&&cr.dusk>=3,tag+': chart colours readable on the chart background '+JSON.stringify(Object.fromEntries(Object.entries(cr).map(([k,v])=>[k,+v.toFixed(1)]))));
  ok(q.errs.length===0,tag+': no page errors '+q.errs.join('|'));await q.context().close()}
// 3 MU: reconciliation and fail-closed
const T=(sym,dc,ac,hm)=>p.evaluate(([sym,dc,ac,hm])=>{const NY=Date.UTC(2026,11,16,hm?20:19,hm?55:50)/1000;__wt.D.items[sym]=__wt.D.items[sym]||{};__wt.D.items[sym].tf={'5m':{ind:{t:[NY],o:[ac],h:[ac],l:[ac],c:[ac]}},'1d':{ind:{t:[Date.UTC(2026,11,16,5)/1000],o:[dc],h:[dc],l:[dc],c:[dc]}}};
  const clk=Date.now();return JSON.stringify({now:new Date(clk).toISOString(),g:__wt.srcGap(sym)})},[sym,dc,ac,hm]);
await p.close();p=await mk(390,844,true);await p.clock.setFixedTime(Date.parse('2026-12-17T14:00:00Z'));
let g=JSON.parse(await T('ZZ1',801.79,800.76,true));ok(g.g&&!g.g.veto&&g.g.pct>0.12&&g.g.pct<0.14&&g.g.hm==='15:55','MU numbers (801.79 vs 800.76, last candle 15:55 ET): gap 0.13% explained, no veto | '+JSON.stringify(g.g));
g=JSON.parse(await T('ZZ2',810,800.76,true));ok(g.g&&g.g.veto,'a gap above 0.25% = veto');
g=JSON.parse(await T('ZZ3',801.79,800.76,false));ok(g.g&&g.g.veto&&g.g.incomplete,'last candle earlier than the closing one = veto (incomplete)');
// 23 Dec 2026, owner: the hand-written MU hold is lifted. MU follows the same measured 0.25% rule as every stock (close_gap_check.py); the hold itself still works for a symbol that is put on the list.
ok(await p.evaluate(()=>Object.keys(__wt.WAIT_HOLD).length===0),'no symbol is held by hand');
// MU buy card: a valid-looking BUY for MU never becomes READY
const M={open:{MU:{kind:'stocks',sig_d:WOLF_SIG_D,px:100,stop:85},ZZT:{kind:'stocks',sig_d:WOLF_SIG_D,px:100,stop:85}},closed:[],wk:{},intense:{open:null},start:WOLF_SIG_D,mkt:{ok:true}};
const q=await mk(390,1000,true,{m4:M});await q.context().close();
const ctx=await b.newContext({viewport:{width:390,height:1000},serviceWorkers:'block'});const m=await ctx.newPage();await wolfReady(m,{m4:M,px:{MU:100,ZZT:100}});await m.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await m.addInitScript(()=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1');localStorage.setItem('wt_todo','1')});await m.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await m.waitForTimeout(2500);
const free=await m.evaluate(a=>decide(a),'MU|m4|'+WOLF_SIG_D);ok(free.k==='READY','MU with equal closes is READY like any stock: '+free.k+'/'+free.why);
const gap=await m.evaluate(a=>{const c=__wt.D.items.MU.tf['1d'].ind.c,o=c[c.length-1];c[c.length-1]=o*1.004;const d=decide(a);c[c.length-1]=o;return d},'MU|m4|'+WOLF_SIG_D);ok(gap.k!=='READY'&&gap.why==='sources','MU with closes 0.4% apart still stops: '+gap.k+'/'+gap.why);
await m.evaluate(()=>{__wt.WAIT_HOLD.MU=1});
const dz=await m.evaluate(([a,c])=>({mu:decide(a),zz:decide(c)}),['MU|m4|'+WOLF_SIG_D,'ZZT|m4|'+WOLF_SIG_D]);
ok(dz.mu.k!=='READY'&&dz.mu.why==='sources','a held symbol is not READY: '+dz.mu.k+'/'+dz.mu.why);ok(dz.zz.k==='READY','another symbol (ZZT) is still READY: '+dz.zz.k+'/'+dz.zz.why);
ok(/Entry paused/.test(await m.evaluate(pid=>decText(decide(pid)).replace(/<[^>]+>/g,''),'MU|m4|'+WOLF_SIG_D)),'a held symbol says entry paused');
const lv=await m.evaluate(()=>{const f=(px,fr)=>{const x={t:[Math.floor(Date.now()/1000)-60],o:[100],h:[100.5],l:[99.5],c:[100]};return wcLive(x,{px,t:'ZZT'},fr,'ZZT').c[0]};return {far5:f(106,'5m'),near5:f(100.4,'5m'),far1d:f(106,'1d')}});
ok(lv.far5===100,'5m: a live price 6% away from the last candle is ignored (no stretched candle) | '+JSON.stringify(lv));ok(lv.near5===100||lv.near5===100.4,'5m near price allowed');
const tp=await m.evaluate(()=>{const pc=[];let v=100;for(let i=0;i<60;i++){v*=1+(i%2?0.02:-0.02);pc.push(v)}const now=Date.now(),x5={pc,tm:pc.map((_,i)=>Math.floor(now/60000)-5*(60-i))},small={pc:pc.map(v=>100+(v-100)/10),tm:x5.tm},dly={pc:pc.concat(pc),tm:pc.concat(pc).map((_,i)=>Math.floor(now/60000)-1440*(122-i))},it={tf:{'5m':small,'1d':dly}},p1=small.pc[59],R=(n,g)=>100*turnR('ZZT',it,false,new Date(now+n*5*60000),'5m').hi/p1;return {m40:R(8,true),h6:R(72,false),d5:R(390,false)}});
ok(Math.abs(tp.m40/100-1)<0.011,'range for a turn 40 minutes away is a small move (not daily-sized) | '+JSON.stringify(tp));ok(tp.h6>100&&tp.d5>tp.h6,'range grows with the time to the turn');
const ft=await m.evaluate(()=>{const D0=Date.UTC(2026,11,17)/60000,tm=[];for(let k=0;k<26;k++)tm.push(D0-1440+18*60+50+k*5);for(let k=0;k<=72;k++)tm.push(D0+14*60+30+k*5);const o=futTimes(tm,'5m',false,9);const hm=x=>{const d=new Date(x*60000);return d.toISOString().slice(5,16)};return {last:hm(tm[tm.length-1]),f:o.map(hm)}});
ok(ft.last==='12-17T20:30'&&ft.f[0]==='12-17T20:35'&&ft.f[4]==='12-17T20:55'&&ft.f[5]==='12-18T14:30'&&ft.f[6]==='12-18T14:35','5m future bar times: finish today session (20:55 UTC) then open 14:30 UTC (09:30 ET) next trading day | '+JSON.stringify(ft));
const ag=await m.evaluate(()=>{const it={tf:{'5m':{fmp:{up:true}},'15m':{fmp:{up:false}},'1h':{fmp:{up:true}}}};const pc=[];let v=100;for(let i=0;i<60;i++){v*=1+(i%2?0.02:-0.02);pc.push(v)}const x={pc:pc.concat(pc),tm:pc.concat(pc).map((_,i)=>Math.floor(Date.now()/60000)-1440*(122-i))},q={tf:{'1d':x}},PX=n=>{const r=turnR('ZZT',q,false,new Date(Date.now()+n*864e5),'1d');return r?r.hi:null};return {far:PX(60),near:PX(4)}});
// the direction note reads the one price line (real data, clock after the snapshot's last candle)
const m2=await mk(390,844,true);await m2.clock.setFixedTime(Date.parse('2026-12-17T20:50:00Z'));Object.assign(ag,await m2.evaluate(async()=>{await ensureCh('NVDA');const I=__wt.D.items.NVDA,fs=['15m','1h','4h','1d'].filter(f=>__wt.dirOne('NVDA',I,false,f));return {h:phAgree('NVDA',I,fs,false).replace(/<[^>]+>/g,' '),n:fs.length,u:fs.filter(f=>__wt.upSay('NVDA',I,__wt.dirOne('NVDA',I,false,f))===true).length,d:fs.filter(f=>__wt.upSay('NVDA',I,__wt.dirOne('NVDA',I,false,f))===false).length}}));await m2.close();
ok(ag.n>=2&&(ag.u===ag.n?/Price line: up on all /.test(ag.h):ag.d===ag.n?/Price line: down on all /.test(ag.h):ag.h.includes(ag.u+ag.d<ag.n?'Price: '+ag.u+' up, '+ag.d+' down, '+(ag.n-ag.u-ag.d)+' flat · ':'Price line: up on '+ag.u+' of '+ag.n+' · '))&&/right about half the time/.test(ag.h),'the direction count is read from the one price line and named plainly | '+ag.u+'/'+ag.n+' '+ag.h.slice(0,120));ok(ag.far>ag.near&&ag.near>0,'a far date has a price range too, and a wider one | '+JSON.stringify({far:ag.far,near:ag.near}));
const ny=await m.evaluate(()=>({a:nyTag(new Date('2026-12-12T01:00:00Z')),b:nyTag(new Date('2026-12-18T15:35:00Z')),c:phWhen(new Date('2026-12-12T01:00:00Z'),'1h',true,true).replace(/<[^>]+>/g,'')}));
ok(ny.a==='Fri 20:00 NY, after the close'&&ny.b==='Fri 10:35 NY','New York time tag (Sat 02:00 Oslo = Fri 20:00 NY) | '+JSON.stringify(ny));ok(/Fri 20:00 NY/.test(ny.c),'phases card shows NY time for stocks | '+ny.c);
const pg=await mk(390,844,true);const pm=await pg.evaluate(async()=>{await ensureCh('NVDA');const it=__wt.D.items.NVDA;localStorage.removeItem('wt_tfsel');const a=phases('NVDA',it);localStorage.setItem('wt_tfsel',JSON.stringify(['5m','15m','30m','1h','2h','3h','4h','8h','1d','1w','2w','1M']));const c=phases('NVDA',it);localStorage.removeItem('wt_tfsel');const ch=h=>[...h.matchAll(/data-ph="([^"]+)"/g)].map(x=>x[1]);return {main:ch(a),all:ch(c),btn:/data-tfed="ph"/.test(a),btn2:/data-tfed="ph"/.test(c)}});
ok(pm.main.every(f=>['15m','1h','4h','1d','1w','1M'].includes(f))&&pm.main.length>=3&&pm.all.length>pm.main.length&&pm.btn&&pm.btn2,'Growth/decline shows main timeframes by default, others behind a switch | '+JSON.stringify(pm));

// 22 Dec 2026 (owner): timeframe table = 15m,1h,4h,1D,1M by default + "more" switch; turn prices come with a candle-based range and are never absurd
{const pg2=await mk(390,844,true);await pg2.clock.setFixedTime(Date.parse('2026-12-17T20:50:00Z'));const r=await pg2.evaluate(async()=>{await ensureCh('NVDA');const it=__wt.D.items.NVDA;const tf=it.tf;localStorage.removeItem('wt_tfsel');const a=boxes('NVDA',tf);localStorage.setItem('wt_tfsel',JSON.stringify(['5m','15m','30m','1h','2h','3h','4h','8h','1d','1w','2w','1M']));const c=boxes('NVDA',tf);localStorage.removeItem('wt_tfsel');
  const ch=h=>[...h.matchAll(/class="box"[^>]*data-c="([^"]+)"/g)].map(x=>x[1]);
  const x=tf['5m']||tf['15m'],f5=tf['5m']?'5m':'15m',cr=false,p0=it.px,out=[];for(const n of [1,3,12,36,78]){const d=new Date(Date.now()+n*5*60e3*(f5==='5m'?1:3));const q=turnR('NVDA',it,cr,d,f5);out.push(q?{n,mv:Math.log(q.hi/q.origin),sh:q.sh,lo:q.lo<q.origin&&q.origin<q.hi}:null)}
  return {main:ch(a),all:ch(c),btn:/data-tfed="tb"/.test(a),btn2:/data-tfed="tb"/.test(c),out}});
ok(r.main.every(f=>['15m','1h','4h','1d','1w','1M'].includes(f))&&r.main.length>=3&&r.all.length>r.main.length&&r.btn&&r.btn2,'Cycle Line timeframe table: main timeframes by default, rest behind a switch | '+JSON.stringify([r.main,r.all.length]));
ok(r.out.every(o=>o&&o.lo&&Math.abs(o.mv/o.sh-.76)<1e-6),'range = 0.76 normal moves for that time, the tested size | '+JSON.stringify(r.out.slice(0,4)));
ok(r.out.filter(o=>o.n<=3).every(o=>o.mv<0.03),'a turn 5-15 minutes away never moves the price more than 3%: '+JSON.stringify(r.out.filter(o=>o.n<=3).map(o=>+o.mv.toFixed(4))));
await pg2.context().close()}

// 22 Dec 2026 (owner): tapping the RSI / MACD panel of the WOLF chart shows the vertical line with date/time (and the panel value), like the price panel
{const pg3=await mk(390,844,true);const r=await pg3.evaluate(async()=>{await ensureCh('NVDA');wolfChart('NVDA');await new Promise(r=>setTimeout(r,1500));const sv=document.querySelector('svg[data-wcsvg]');if(!sv)return {err:'no svg'};
  const rc=sv.getBoundingClientRect(),H=+sv.dataset.wh,o={};for(const [k,y] of [['p',+sv.dataset.wtop+60],['r',+sv.dataset.yr+20],['m',+sv.dataset.ym+20]]){const cx=rc.left+rc.width*0.5,cy=rc.top+rc.height*y/H;wcXAt(sv,cx,cy,false);const g=sv.querySelector('g.wcxg').innerHTML;o[k]={line:/y2="(\d+)/.exec(g)&&+/y2="([\d.]+)/.exec(g)[1],time:/(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+ \w+/.test(g),rsi:/RSI \d+/.test(g),pn:window.WCX.pn}}
  o.H=H;o.yM=+sv.dataset.ym;o.mh=+sv.dataset.mh;return o});
  ok(!r.err&&r.r.time&&r.r.rsi&&r.r.pn==='r'&&r.m.time&&r.m.pn==='m'&&r.p.time&&r.p.pn==='p'&&r.r.line>r.yM,'RSI/MACD touch shows vertical line + date/time + value | '+JSON.stringify(r));
  await pg3.context().close()}
await ctx.close();await b.close();console.log('chart release: '+P+' passed, '+F+' failed');process.exit(F?1:0)})();
