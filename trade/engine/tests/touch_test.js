// A finger sliding back and forth on a chart: the marker line and the date in the row above the chart follow every move, the chart box never changes height or scrolls, no flicker
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const errs=[];
const p=await b.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');localStorage.setItem('wt_lvl','pro')});
for(const t of ['BTC','NVDA']){await p.goto('https://mandanamkl-eng.github.io/wolf/trade/?s='+t+'#'+t,{waitUntil:'networkidle'});await p.waitForTimeout(2500);
 for(const [bi,si] of [[0,0],[0,1],[1,0],[1,1]]){await p.evaluate(([bi,si])=>document.querySelectorAll('.pcw')[bi].querySelector(`[data-pcs="${si}"]`).click(),[bi,si]);await p.waitForTimeout(700);
  const r=await p.evaluate(async([bi,si])=>{const w=document.querySelectorAll('.pcw')[bi],c=w.querySelector('.pcs'),sv=c.children[si].querySelector('svg[data-cx]');sv.scrollIntoView({block:'center'});await new Promise(r=>setTimeout(r,200));
    const h0=c.style.height,sl0=c.scrollLeft,bb=sv.getBoundingClientRect();let hc=0,miss=0,labels=new Set();const mo=new MutationObserver(()=>{if(c.style.height!==h0)hc++});mo.observe(c,{attributes:true,attributeFilter:['style']});
    for(let k=0;k<200;k++){const fr=0.05+0.9*Math.abs(Math.sin(k/9)),x=bb.left+bb.width*fr,y=bb.top+bb.height*0.5;const el=document.elementFromPoint(x,y);if(!el||!el.closest('svg[data-cx]')){miss++;continue}
      el.dispatchEvent(new PointerEvent(k?'pointermove':'pointerdown',{bubbles:true,clientX:x,clientY:y,pointerId:7,pointerType:'mouse'}));await new Promise(r=>requestAnimationFrame(r));const g=sv.querySelector('g.cx line'),lb=sv.previousElementSibling;if(!g||!lb||!lb.matches('.cxR')||!lb.textContent)miss++;else labels.add(lb.textContent);await new Promise(r=>requestAnimationFrame(r))}
    mo.disconnect();return {hc,miss,n:labels.size,sl:c.scrollLeft===sl0}},[bi,si]);
  ok(r.miss===0,`${t} box${bi} slide${si}: label shown on every move (${r.miss} missed)`);ok(r.hc===0,`${t} box${bi} slide${si}: box height stable (${r.hc} changes)`);ok(r.sl,`${t}: box did not scroll`);ok(r.n>20,`${t}: date follows the finger (${r.n} different dates)`)}}
ok(errs.length===0,'no page errors '+errs.join('|'));// real touch: a sideways finger is kept on the chart (page does not scroll), an up/down finger scrolls the page
const tp=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});const q=await tp.newPage();q.on('pageerror',e=>errs.push(e.message));
await q.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await q.addInitScript(()=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');localStorage.setItem('wt_lvl','pro')});
await q.goto('https://mandanamkl-eng.github.io/wolf/trade/?s=BTC#BTC',{waitUntil:'networkidle'});await q.waitForTimeout(2500);
const cdp=await tp.newCDPSession(q);
// a real finger on each of the four charts of a coin and a stock: marker line and date on every move, the page and the height of the box stay
for(const t of ['NVDA','BTC']){await q.evaluate(t=>{location.hash=t},t);await q.waitForTimeout(2000);for(const [bi,si] of [[0,0],[0,1],[1,0],[1,1]]){await q.evaluate(([bi,si])=>document.querySelectorAll('.pcw')[bi].querySelector(`[data-pcs="${si}"]`).click(),[bi,si]);await q.waitForTimeout(800);
 const e=(await q.evaluateHandle(([bi,si])=>{const s=document.querySelectorAll('.pcw')[bi].querySelector('.pcs').children[si].querySelector('svg[data-cx]');s.scrollIntoView({block:'center'});return s},[bi,si])).asElement();await q.waitForTimeout(300);const B=await e.boundingBox(),S0=await q.evaluate(()=>scrollY),h0=await e.evaluate(s=>s.closest('.pcs').getBoundingClientRect().height),got=new Set();let miss=0,hc=0;
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:B.x+B.width*.1,y:B.y+B.height/2}]});
 for(let k=1;k<=60;k++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:B.x+B.width*(.1+.8*Math.abs(Math.sin(k/8))),y:B.y+B.height/2+(k%3)}]});await q.waitForTimeout(16);const r=await e.evaluate(s=>[s.querySelector('g.cx line')?s.previousElementSibling.textContent:'',s.closest('.pcs').getBoundingClientRect().height]);if(!r[0])miss++;else got.add(r[0]);if(Math.abs(r[1]-h0)>.5)hc++}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});const S1=await q.evaluate(()=>scrollY);ok(!miss&&got.size>15&&!hc&&Math.abs(S1-S0)<3,`finger ${t} chart ${bi}${si}: ${miss} missed, ${got.size} readings, ${hc} height changes, page moved ${S1-S0}`)}}
await q.evaluate(()=>{location.hash='BTC'});await q.waitForTimeout(2000);const sv=await q.$('.pcw .pcs > div svg[data-cx]');await sv.evaluate(s=>s.scrollIntoView({block:'center'}));await q.waitForTimeout(300);const bb=await sv.boundingBox();
const y0=await q.evaluate(()=>scrollY);const seen=new Set();let gaps=0;
await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:bb.x+bb.width*0.1,y:bb.y+bb.height/2}]});
for(let k=1;k<=60;k++){const x=bb.x+bb.width*(0.1+0.8*Math.abs(Math.sin(k/8)));await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:bb.y+bb.height/2+(k%3)}]});await q.waitForTimeout(16);
  const tx=await sv.evaluate(s=>s.querySelector('g.cx line')?s.previousElementSibling.textContent:'');if(!tx)gaps++;else seen.add(tx)}
await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
ok(gaps===0,'touch slide: label on every move ('+gaps+' gaps)');ok(seen.size>15,'touch slide: date follows ('+seen.size+')');ok(Math.abs((await q.evaluate(()=>scrollY))-y0)<3,'touch slide: page did not scroll');
// (this test browser cannot scroll with a finger, so check the rule itself: up/down movement is never blocked, sideways movement is)
const dp=await sv.evaluate(s=>{const r=s.getBoundingClientRect(),mk=(type,x,y)=>{const tt=new Touch({identifier:3,target:s,clientX:x,clientY:y});const ev=new TouchEvent(type,{bubbles:true,cancelable:true,touches:type==='touchend'?[]:[tt],changedTouches:[tt]});s.dispatchEvent(ev);return ev.defaultPrevented};
  const cx=r.left+r.width/2,cy=r.top+r.height/2;mk('touchstart',cx,cy);const v1=mk('touchmove',cx,cy-15),v2=mk('touchmove',cx+2,cy-40);mk('touchend',cx,cy-40);
  mk('touchstart',cx,cy);const h1=mk('touchmove',cx+15,cy+2),h2=mk('touchmove',cx+40,cy+3);mk('touchend',cx+40,cy);return {v1,v2,h1,h2}});
ok(!dp.v1&&!dp.v2,'up/down finger on a chart is not blocked (page scrolls) '+JSON.stringify(dp));ok(dp.h1&&dp.h2,'sideways finger stays on the chart '+JSON.stringify(dp));
console.log(`touch: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
