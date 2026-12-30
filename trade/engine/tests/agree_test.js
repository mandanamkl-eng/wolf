// 25 Dec 2026 (Mandana: "the 4h moon goes down, the tables go up"): one direction for one symbol and one timeframe, on every place that shows one.
// Moon side, moon arrow, timeframe square, Price view signs, Wave forecast signs and the sentence "Now ... Next ..." against the Growth and decline line (dirOne / turnPath).
// node -r ./_offline.js agree_test.js ../../index.html      all names; SHARD=0/4 = a quarter of them, NAMES=BTC,KO = only these
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8').replace('window.__wt={','window.__ev=s=>eval(s);window.__wt={');const b=await chromium.launch(),errs=[];
const start=async()=>{const p=await (await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Europe/Oslo'})).newPage();await p.clock.install({time:Date.parse(wolfData('trade/data/elc.json').at)+12e4});   // the moment the data was made
p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1');localStorage.setItem('wt_lvl','pro')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1200);return p};
// four pages side by side: all names of the snapshot in about two minutes
const PG=await Promise.all([0,1,2,3].map(start)),p=PG[0];const ev=s=>p.evaluate(s=>window.__ev(s),s),[K,M]=(process.env.SHARD||'').split('/').map(Number),all=await ev('Object.keys(D.items).filter(t=>!stopD(t))');
const names=process.env.NAMES?process.env.NAMES.split(','):M?all.filter((t,i)=>i%M===K):all,sum={n:0,holds:0,joined:0,split:0,said:0,same:0,real:0},bad={};
const one=(t,pg)=>pg.evaluate(s=>window.__ev(s),`(async()=>{const t=${JSON.stringify(t)};await ensureCh(t);cur=t;const it=D.items[t],cr=kind(t)==='crypto',R={n:0,holds:0,joined:0,split:0,said:0,same:0,real:0,bad:[]},B=(f,w)=>R.bad.push([w,t+' '+f]);
 const side=p=>p<.5,div=document.createElement('div');div.innerHTML=moonCard(t,it);if(/rising|falling/.test(div.querySelector('.mnp').textContent+(div.querySelector('.mns')||{textContent:''}).textContent))B('','a direction word of momentum on the moon card');
 for(const f of ['15m','1h','4h','1d','1w']){const x=(it.tf||{})[f],o=x&&dirOne(t,it,cr,f);if(!o)continue;R.n++;{const mv=(PTF=f,moonNow(t,it)),w=mDir(x),two=o.up!=null&&w!=='flat'&&(w==='up')!==o.up,h=bigChart(x,f),same=Math.abs(o.px/turnO(t,it,cr).px-1)<.003;
   const q=/class="momS"[^>]*>Now: Momentum <b[^>]*>(.)<\\/b> · Next(?:, a rough guess: price <b[^>]*>(.)<\\/b>|, a rough guess: price (almost unchanged))<\\/div>/.exec(h);
   if(/class="momS"/.test(h)!==two||two&&(!q||q[1]!==(w==='up'?'↗':'↘')||q[2]&&q[2]!==(o.up?'↗':'↘')))B(f,'Momentum sentence');
   if(two&&q&&(!!q[3]!==same||/price almost unchanged/.test(h.split('class="cyN"')[1]||'')&&q[2]))B(f,'arrow beside almost unchanged');
   if(!mv||mv.f!==f||mv.m!==w)B(f,'Momentum word of the head');
   {const flat=o.up==null||same,st=moonState(t,it,1),hd=moonSay(t,it)+moonRead(t,it);if(flat!==(mv.nx==='flat')||!flat&&mv.nx!==(o.up?'up':'dn')||(mv.pl!=null&&(flat?/may go (up|down)/.test(hd)||!/may hold/.test(hd):!hd.includes('may go '+(o.up?'up':'down'))))||flat!==/holds near/.test(st)||flat!==/^The price holds near/.test(moonJoin(t,it,f)))B(f,'price word of the head')}
   if(!boxIn(f,x,boxDir(t,f)).includes(o.up==null||same?'price line flat, momentum '+(w==='flat'?'flat':w==='up'?'up':'down'):w==='flat'?'momentum flat':w===(o.up?'up':'dn')?'price line and momentum':'but momentum '+(w==='up'?'up':'down')))B(f,'Momentum word of the square');if(two)R.said++;if(two&&same)R.same++}
  if(o.up==null){R.holds++;continue}
  if(side(moonAt(t,it,f))!==o.up)B(f,'moon side');if(boxDir(t,f)!==(Math.abs(o.px/turnO(t,it,cr).px-1)<.003?'flat':o.up?'up':'dn'))B(f,'square');
  const a=[...div.querySelectorAll('.mnt')].find(e=>e.dataset.c===f);if(a&&a.querySelector('b')&&a.querySelector('b').textContent!==(o.up?'↑':'↓'))B(f,'moon arrow');
  const j=moonJoin(t,it,f);if(!/^The price holds near/.test(j)&&!j.includes(o.up?'growth':'decline')||!j.includes(fmtP(o.px)))B(f,'sentence');if(/^Now:/.test(j))R.joined++;if(/Not confirmed/.test(j))R.real++;if(mDir(x)!=='flat'&&(mDir(x)==='up')!==o.up)R.split++;
  if(x.pc&&x.pc.length&&x.ind){const m=srNow(t,it,kind(t)==='crypto',f),q=srOne(t,it,f);if(m.r!=null&&q.r[0]!==m.r||m.s!=null&&q.s[0]!==m.s)B(f,'support and resistance')}
  if(f==='4h'){const pp=passport(t,it),m=/<b>(\\d+) of 100<\\/b> (stocks|coins) were higher after 10/.exec(pp);if(!TNOT.test(t)&&(!m||!/not the chance of/.test(pp)||/<b>\\d+%<\\/b> of cases/.test(pp)))B(f,'chance of this name');const h=boxIn(f,x,boxDir(t,f)),d=boxDir(t,f);if(d!=='flat'&&!h.includes('price line '+(d==='up'?'up':'down'))&&!h.includes('price line and momentum '+(d==='up'?'up':'down')))B(f,'square')}
  for(const [F,mo] of [[x.fmp,false],[x.fmm,true]])if(F&&F.nt!=null&&(!!F.up!==o.up)!==/All timeframes together/.test(cyLine(F,f,mo)))B(f,'sentence under a chart');
  const Q=turnRows(x,f,cr),Y=turnPath(t,it,cr,Q,f).filter(Boolean).map(v=>v.kind),g=h=>{div.innerHTML=h;return [...div.querySelectorAll('text[data-turn]:not([data-tf])')].map(e=>[e.dataset.turn,e.textContent.trim().split(' ')[0]])};
  const card=div.innerHTML;const pv=g(priceChart(x,f));pv.forEach((q,i)=>{if(q[0]!==Y[i]||!q[1].startsWith(turnMark(Y[i])))B(f,'Price view sign')});
  const wf=g(momFcChart(x,f));wf.forEach(q=>{if(!q[1].startsWith(turnMark(q[0])))B(f,'Wave forecast sign')});if(wf.length&&wf.some((q,i)=>q[0]!==Y[i]))B(f,'Wave forecast turn');div.innerHTML=card;if(!div.querySelector('.mnt'))div.innerHTML=moonCard(t,it)}
 return R})()`);
const todo=names.slice();await Promise.all(PG.map(async pg=>{for(let t;t=todo.shift();){try{const r=await one(t,pg);for(const k in sum)sum[k]+=r[k];for(const [w,s] of r.bad)(bad[w]=bad[w]||[]).push(s)}catch(e){(bad.error=bad.error||[]).push(t+' '+e.message.slice(0,120))}}}));
for(const w of ['a direction word of momentum on the moon card','moon side','square','moon arrow','sentence','Price view sign','Wave forecast sign','Wave forecast turn','sentence under a chart','Momentum sentence','arrow beside almost unchanged','Momentum word of the head','price word of the head','Momentum word of the square','chance of this name','square','support and resistance','error'])ok(!bad[w],w+' against the Growth and decline line: '+(bad[w]||[]).length+' · '+(bad[w]||[]).slice(0,4));
ok(sum.said===sum.split&&(sum.said>0||names.length<20),'Momentum sentence on every chart where the two go two ways, and only there: '+sum.said+' of '+sum.n);
ok(sum.n>names.length*2,'charts compared '+sum.n);
// the lists end up with the direction of the symbol's own page
await ev("cur=null;FAV=['NVDA','BTC','KO','TSLA'].filter(t=>D.items[t]);PAGE='watch';render()");await p.waitForTimeout(3500);
const L=await ev("[...document.querySelectorAll('svg.moon[data-mnl]')].map(e=>{const [t,f]=e.dataset.mnl.split('|'),o=dirOne(t,D.items[t],kind(t)==='crypto',f),m=MND.get(e.dataset.mnl),q=document.createElement('div');q.innerHTML=moon(moonAt(t,D.items[t],f),+e.getAttribute('width'));const d=v=>[...v.querySelectorAll('path')].map(z=>z.getAttribute('d'));return [e.dataset.mnl,!!o&&!!m&&m.up===o.up,d(e).includes(d(q)[0])]})");
ok(L.length>=3&&L.every(x=>x[1]&&x[2]),'Watchlist moons = the page: '+JSON.stringify(L));
// 26 Dec 2026: the fact table in Pro and the record under it must be of one rule (142 of 347 names had two)
const RU=await ev("(()=>{const bad=[];let n=0;const was=LVL;LVL='pro';for(const t of Object.keys(D.items)){const q=plainOf(t);if(!q||!q.pro)continue;const d=document.createElement('div');d.innerHTML=ansCard(t,D.items[t]);const m=/(\\d+)% won/.exec((d.querySelector('details.tap1>summary')||{}).textContent||'');if(!m)continue;n++;if(+m[1]!==q.pro.win)bad.push(t)}LVL=was;return {n,bad}})()");
ok(RU.n>50&&!RU.bad.length,'one rule and one record on every stock page: '+RU.n+' names, different '+RU.bad.length+' '+RU.bad.slice(0,5));
ok(!errs.length,'no page errors '+errs.slice(0,3));console.log('compared',JSON.stringify(sum));console.log(`agree: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})().catch(e=>{console.log('test crashed',e.message);process.exit(1)});
