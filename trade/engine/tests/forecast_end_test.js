// Touch-to-read date reaches the end of every forecast: the last of the 4 growth/decline dates on all four charts
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const errs=[];
for(const t of ['BTC','ETH','NVDA','TSLA']){const p=await b.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});p.on('pageerror',e=>errs.push(e.message));
 await wolfReady(p,{px:{},clock:true,elc:false,T0:Date.parse(wolfData('trade/data/elc.json').at)+18e4});   // the clock of the data: without a fresh price the Wave forecast draws nothing ahead (25 Dec 2026)
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 await p.addInitScript(()=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');localStorage.setItem('wt_lvl','pro')});
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/#'+t,{waitUntil:'networkidle'});await p.waitForTimeout(2500);
 const last=await p.evaluate(()=>{const c=[...document.querySelectorAll('#view .sum')].find(x=>[...x.querySelectorAll('b')].some(h=>/Growth and decline phases/.test(h.textContent)&&h.textContent.trim().length<40&&h.closest('.sum')===x));if(!c)return null;   /* the card with that heading (other cards only mention the phases in their help text) */const d=[...c.querySelectorAll('.phR span')].map   /* a phase row holds its date in a span since the one-line-per-row layout */(x=>x.textContent).filter(x=>/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+ \w+/.test(x.trim()));return d.map(x=>x.trim().slice(0,10))});
 const ends=[];for(const [bi,si] of [[0,0],[0,1],[1,0],[1,1]]){await p.evaluate(([bi,si])=>document.querySelectorAll('.pcw')[bi].querySelector(`[data-pcs="${si}"]`).click(),[bi,si]);await p.waitForTimeout(600);
  const sv=await p.evaluateHandle(([bi,si])=>document.querySelectorAll('.pcw')[bi].querySelectorAll('.pcs > div')[si].querySelector('svg[data-cx]'),[bi,si]);await sv.evaluate(s=>s.scrollIntoView({block:'center'}));await p.waitForTimeout(150);const bb=await sv.boundingBox();
  await p.evaluate(([x,y])=>document.elementFromPoint(x,y).dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:x,clientY:y,pointerId:1})),[bb.x+bb.width*0.995,bb.y+bb.height*0.5]);await p.waitForTimeout(150);   // the read-out is drawn on the next frame
  ends.push(await sv.evaluate(s=>(s.closest('.pcs>div')||s.parentElement).querySelector('.cxR').textContent.replace('≈','').split('·')[0].trim()))}
 const day=s=>new Date(s.replace(/^\w+ /,'')+' 2026').getTime()||new Date(s.replace(/^\w+ /,'')+' 2027').getTime();
 if(last&&last.length){const D=s=>{const m=s.trim().replace(/^\w+ /,'').split(',')[0];let d=new Date(m+' 2026');if(d.getMonth()<6)d=new Date(m+' 2027');return d.getTime()};const L=Math.max(...last.map(D));ends.forEach((e,i)=>ok(D(e)>=L-864e5,`${t} chart ${i}: reaches ${e} (last phase ${new Date(L).toDateString()})`))}
 else ok(false,t+' no phases card');await p.close()}
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`forecast end: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
