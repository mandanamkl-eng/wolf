// investor-demo polish (18 Dec 2026): empty Watchlist is never folded shut and offers quick-add; tile labels fit on a phone; tabs never wrap.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await ctx.clock.install({time:Date.parse('2026-12-17T15:00:00Z')});
const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{localStorage.setItem('wt_inst','1');localStorage.setItem('wt_lvl','pro')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'}).catch(()=>{});await p.waitForTimeout(2500);
const mt=await p.evaluate(()=>[...document.querySelectorAll('#mk .mtb button')].map(b=>b.getBoundingClientRect().height));
ok(mt.length>=3&&Math.max(...mt)<=44,'market tabs stay on one line in Pro at 390 px: '+mt);
const lab=await p.evaluate(()=>[...document.querySelectorAll('.pt small')].slice(0,4).map(s=>s.scrollWidth<=s.clientWidth+1));
ok(lab.length&&lab.every(Boolean),'tile labels are not cut at 390 px: '+lab);
for(const l of ['beg','adv']){await p.evaluate(l=>{localStorage.setItem('wt_lvl',l);setLvl(l);go('trade')},l);await p.waitForTimeout(900);
  const y=await p.evaluate(()=>{const b=document.querySelector('#view [data-lvl]');return b?b.getBoundingClientRect().top+scrollY:9e9});ok(y<700,`owner 18 Dec: ${l} level switch near the top of Home (y=${Math.round(y)})`)}
await p.evaluate(()=>{__wt.FAV.length=0;go('watch')});await p.waitForTimeout(800);
ok(await p.isVisible('#wlq'),'empty Watchlist shows the add box (not folded shut)');
ok((await p.$$('[data-wqa]')).length===6,'empty Watchlist offers quick-add chips');
// owner 18 Dec: swipe sideways = back to Home; a swipe that starts on a chart does not leave the page
const swipe=(sel,dx)=>p.evaluate(([sel,dx])=>{const el=document.querySelector(sel);if(!el)return 'nosel';const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+Math.min(r.height/2,40);
  const T=(X)=>new Touch({identifier:1,target:el,clientX:X,clientY:y});el.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[T(x)],changedTouches:[T(x)]}));
  el.dispatchEvent(new TouchEvent('touchend',{bubbles:true,touches:[],changedTouches:[T(x+dx)]}));return 'ok'},[sel,dx]);
await p.evaluate(()=>{go('trade')});await p.fill('#q','NVDA');await p.evaluate(()=>document.getElementById('f').requestSubmit());await p.waitForTimeout(2500);
await swipe('#wcBox svg, #wcBox',-150);await p.waitForTimeout(400);ok(!!(await p.$('#bk')),'swipe on the chart keeps the stock page');
await p.evaluate(()=>window.scrollTo(0,0));const sw=await swipe('#view h2, #view .sum, #view',-150);await p.waitForTimeout(1500);
ok(sw==='ok'&&!(await p.$('#bk'))&&await p.isVisible('[data-lvl]'),'swipe left on a stock page goes back to Home '+sw+' '+JSON.stringify(await p.evaluate(()=>[!!document.getElementById('bk'),[...document.querySelectorAll('[data-lvl]')].map(e=>e.checkVisibility()),scrollY])));
await p.evaluate(()=>go('news'));await p.waitForTimeout(600);await swipe('#view h3',160);await p.waitForTimeout(700);ok(await p.evaluate(()=>!!document.querySelector('#view [data-lvl]')),'swipe right on News goes back to Home');
ok(!errs.length,'no page errors '+errs.join(' | '));
console.log(`polish: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
