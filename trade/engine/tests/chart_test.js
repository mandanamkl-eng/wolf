// Mandana line card: 2 slides (price + forecast), growth/decline zones, divergence lines, positive/negative fill; every timeframe of many symbols, no errors
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const errs=[];
const p=await b.newPage({viewport:{width:390,height:900},serviceWorkers:'block'});p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{localStorage.setItem('wt_tfsel',JSON.stringify(['5m','10m','15m','30m','1h','2h','3h','4h','8h','1d','1w','2w','1M']));localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');localStorage.setItem('wt_lvl','pro')});
let zones=0,dvp=0,fills=0,checked=0;
for(const t of ['BTC','ETH','SOL','DOGE','NVDA','TSLA','AAPL','AMD','QQQ','SPY']){await p.goto('https://mandanamkl-eng.github.io/wolf/trade/?s='+t+'#'+t,{waitUntil:'networkidle'});await p.waitForTimeout(2000);
  const card=()=>p.evaluateHandle(()=>{const h=[...document.querySelectorAll('#view b')].find(x=>x.textContent.trim()==='Cycle Line · Momentum (live)');return h&&h.closest('.sum')});
  if(!(await (await card()).evaluate(e=>!!e))){ok(false,t+' no Mandana card');continue}
  const tfs=await (await card()).evaluate(e=>[...e.querySelectorAll('.tabs button')].map(x=>x.textContent.trim()));
  for(const f of tfs){await (await card()).evaluate((e,f)=>[...e.querySelectorAll('.tabs button')].find(x=>x.textContent.trim()===f).click(),f);await p.waitForTimeout(250);
    const r=await (await card()).evaluate(e=>{const s=e.querySelector('.pcs');const svg=e.querySelectorAll('svg');const bad=[...e.querySelectorAll('svg *')].some(n=>[...n.attributes].some(a=>/NaN|undefined|Infinity/.test(a.value)));
      return {boxes:e.querySelectorAll('.pcw').length,slides:s?s.children.length:0,svgs:svg.length,bad,zones:s?s.children[0].querySelectorAll('rect[fill^="rgba(22,163,74"],rect[fill^="rgba(220,38,38"]').length:0,
        dvp:s?[...s.children[0].querySelectorAll('line')].filter(l=>/#4ade80|#f87171|#4FD1A5|#FF7A66|--up|--dn/i.test(l.getAttribute('stroke'))&&!/3 3/.test(l.getAttribute('stroke-dasharray')||'')).length:0,fill:e.querySelectorAll('polygon[fill^="rgba(34,197,94"],polygon[fill^="rgba(239,68,68"]').length}});
    checked++;ok(r.slides===2&&r.boxes===2,`${t} ${f}: 2 slides top + 2 slides momentum (${r.slides}, boxes ${r.boxes})`);ok(!r.bad,`${t} ${f}: no NaN in the drawing`);zones+=r.zones>0;dvp+=r.dvp>0;fills+=r.fill>0}}
ok(zones>10,'growth/decline zones drawn on many charts: '+zones);ok(dvp>5,'divergence lines on the price on several charts: '+dvp);ok(fills>checked*0.8,'positive/negative fill on almost every chart: '+fills+'/'+checked);
// swipe: second slide visible after scrolling
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/#BTC',{waitUntil:'networkidle'});await p.waitForTimeout(2000);
await p.evaluate(()=>{const c=document.querySelector('.pcs');c.scrollLeft=c.clientWidth;c.dispatchEvent(new Event('scroll'))});await p.waitForTimeout(300);
ok(await p.evaluate(()=>{const d=document.querySelector('.pcs').nextElementSibling.querySelectorAll('i');return d[1].style.opacity==='1'&&d[0].style.opacity==='0.3'}),'dots follow the swipe');
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`charts: ${P} passed, ${F} failed (${checked} charts)`);await b.close();process.exit(F?1:0)})()
