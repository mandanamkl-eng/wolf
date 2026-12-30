// Scorecard row 40: axe (WCAG 2 A and AA) on every section of a symbol page as a phone shows it, dark and light, Simple and Pro, and on the full-screen chart. 0 faults.
// The number in the words of a chart must be named: the last candle's close is not the live price.
process.env.WOLF_ML='1';
const {chromium}=require('playwright'),fs=require('fs');let axe;try{axe=fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8')}catch(e){console.log('NOT RUN: axe-core is not installed (npm i axe-core)');process.exit(1)}
let P=0,X=0;const ok=(c,n,d)=>{if(c)P++;else{X++;console.log('FAIL',n,d===undefined?'':JSON.stringify(d).slice(0,1500))}};
(async()=>{const b=await chromium.launch();
const run=async(lv,look,sym)=>{const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await c.clock.install({time:Date.parse('2026-12-17T20:45:00Z')});const p=await c.newPage();
 await p.addInitScript(([l,k])=>{for(const [a,v] of [['wt_lvl',l],['wt_look',k],['wt_inst','1'],['wt_welcomed','1']])localStorage.setItem(a,v)},[lv,look]);
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/#'+sym);await p.waitForTimeout(3000);await p.addScriptTag({content:axe}).catch(()=>p.evaluate(axe));
 const see=async(n)=>{const v=await p.evaluate(async()=>(await axe.run(document,{runOnly:['wcag2a','wcag2aa'],resultTypes:['violations']})).violations.flatMap(v=>v.nodes.map(n=>v.id+' '+n.target.join(' ').slice(0,90)+' | '+n.html.slice(0,110)+' | '+(((n.any[0]||{}).data||{}).contrastRatio||''))));ok(!v.length,`${sym} ${lv} ${look} ${n}`,v)};
 await see('opens');
 if(lv==='beg'){const m=await p.$('.mlFront .mlMore, .det .mlMore');if(m){await m.click();await p.waitForTimeout(900);await see('More')}}
 else{const T=await p.$$eval('.mlTabs button',x=>x.map(e=>e.innerText.trim()));ok(T.length>=4,`${sym} pro: the sections are there`,T);for(let i=0;i<T.length;i++){await p.evaluate(i=>document.querySelectorAll('.mlTabs button')[i].click(),i);await p.waitForTimeout(900);await see(T[i]);
   if(/Chart/.test(T[i])){const a=await p.evaluate(()=>{const s=document.querySelector('svg[data-wcsvg]');return s?[s.getAttribute('role'),s.getAttribute('aria-label')]:null});ok(a&&a[0]==='img'&&a[1]&&a[1].length>40,`${sym} the WOLF chart says in words what it shows`,a);
     const u=await p.$$eval('svg[role=img][data-cx],svg[data-wcsvg]',x=>x.map(e=>e.getAttribute('aria-label')||'').filter(t=>/last [\d,]/.test(t)&&!/last close [\d,]/.test(t)));ok(!u.length,`${sym} the last number is named as the close of the last candle`,u);
     await p.evaluate(()=>document.querySelector('[data-wcfull]').click());await p.waitForTimeout(900);await see('full screen');await p.evaluate(()=>document.getElementById('wcX').click());await p.waitForTimeout(500)}}}
 await c.close()};
for(const look of ['dark','light'])for(const lv of ['pro','beg'])await Promise.all(['NVDA','BTC'].map(s=>run(lv,look,s)));
await b.close();console.log(`axe on symbol sections: ${P} passed, ${X} failed`);process.exit(X?1:0)})();
