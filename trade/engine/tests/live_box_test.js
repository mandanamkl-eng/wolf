// Live timeframe boxes (owner 18 Dec 2026): liveTf() must give the same z / direction as the full Cycle Line formula with the live price as the newest close (same candle and new candle). Run: node -r ./_offline.js live_box_test.js
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({serviceWorkers:'block'});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/#NVDA',{waitUntil:'networkidle'});await p.waitForTimeout(2000);
const r=await p.evaluate(()=>{let worst=0,cnt=0,dirOk=0,barsOk=0;const now=Date.now();
 for(let s=0;s<60;s++){let c=[100];for(let i=1;i<1300;i++)c.push(c[i-1]*Math.exp((Math.random()-0.5)*0.02));const T=c.map((_,i)=>now-(1300-i)*3600e3+1800e3);
  for(const mode of ['same','new']){const tm=mode==='same'?T:T.map(t=>t-3600e3);const x=elc(c,null,null,null,tm);const R=v=>Math.round(v*100)/100;x.vh=x.vh.map(R);x.pc=x.pc.map(v=>+v.toPrecision(6));
   const px=c[c.length-1]*(1+(Math.random()-0.5)*0.03);const ok=liveTf(x,px,'1h',true);const ref=mode==='same'?elc([...c.slice(0,-1),px]):elc([...c,px]);
   if(!ok){cnt=-999;continue}worst=Math.max(worst,Math.abs(x.z-ref.z));cnt++;dirOk+=x.up===ref.up;barsOk+=x.bars===ref.bars}}
 return {cnt,worst,dirOk,barsOk}});
console.log(JSON.stringify(r),'errors',errs.length);await b.close()})()
