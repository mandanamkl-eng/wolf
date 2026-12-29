// Scorecard row 16: the browser refuses every script that is not WOLF's own or TradingView's. 1) no code inside HTML tags, 2) the fingerprints in index.html are right,
// 3) the app walks through its pages without one refusal, 4) a script put into the page by a stranger does not run, 5) the buttons that had code in their tag still work.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');const F=path.resolve(process.argv[2]||WOLF_INDEX),T=path.dirname(F),H=fs.readFileSync(F,'utf8');let P=0,X=0;const ok=(c,n,d)=>{if(c)P++;else{X++;console.log('FAIL',n,d===undefined?'':JSON.stringify(d).slice(0,500))}};
const {stamp}=require('../../tools/csp.js');ok(stamp(H)===H,'fingerprints are old: run node trade/tools/csp.js');
const pol=/http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(H)[1],scr=pol.split(';').find(x=>/script-src/.test(x));ok(!/unsafe/.test(scr),'script-src without unsafe-inline and unsafe-eval',scr);
for(const f of ['index.html',...fs.readdirSync(T).filter(f=>/\.js$/.test(f))]){const s=fs.readFileSync(path.join(T,f),'utf8'),b=[...s.matchAll(/<[a-z][^<>]{0,900}?\son[a-z]{3,16}=\\?["'`]/g)].map(m=>m[0].slice(-60));ok(!b.length,'no code inside a tag: '+f,b)}
(async()=>{const b=await chromium.launch();for(const lv of ['beg','pro']){const c=await b.newContext({viewport:{width:390,height:844}}),p=await c.newPage(),er=[],bad=[];p.on('pageerror',e=>er.push(e.message));
  await c.exposeBinding('__bad',(_,x)=>bad.push(x));
  await p.addInitScript(lv=>{localStorage.setItem('wt_lvl',lv);localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1');document.addEventListener('securitypolicyviolation',e=>{if(/script/.test(e.effectiveDirective))__bad(e.effectiveDirective+' '+e.blockedURI+' '+String(e.sample).slice(0,60)+' '+e.lineNumber)})},lv);
  await p.clock.install({time:Date.parse('2026-12-17T20:45:00Z')});await p.goto('https://mandanamkl-eng.github.io/wolf/trade/');await p.waitForTimeout(2500);
  for(const g of ['sig','news','company','watch','trade']){await p.evaluate(g=>document.querySelector(`#nav [data-pg=${g}]`).click(),g);await p.waitForTimeout(500)}
  // a list that remembers whether it was open
  const m=await p.evaluate(async()=>{const d=document.querySelector('#homeMore');const k=d.dataset.tg,w=()=>new Promise(r=>setTimeout(r,60));d.open=true;await w();const a=localStorage.getItem(k);d.open=false;await w();return [k,a,localStorage.getItem(k)]});ok(m[0]&&m[1]==='1'&&m[2]==='0',lv+' a list remembers if it was open',m);
  await p.evaluate(()=>{location.hash='NVDA'});await p.waitForTimeout(1500);
  const t=await p.evaluate(async()=>{const d=document.querySelector('#view details[data-tg]');if(!d)return null;const was=d.open;d.open=!was;await new Promise(r=>setTimeout(r,60));return localStorage.getItem(d.dataset.tg)===(was?'0':'1')});ok(t!==false,lv+' and on a symbol page',t);
  // two charts side by side: the dots under them follow the finger
  const s=await p.evaluate(async()=>{const r=document.querySelector('#view [data-pcsl]');if(!r||r.scrollWidth<=r.clientWidth)return null;const q=()=>[...r.nextElementSibling.querySelectorAll('i')].map(d=>d.style.opacity).join();const a=q();r.style.scrollSnapType='none';r.style.scrollBehavior='auto';r.scrollLeft=r.clientWidth;await new Promise(f=>setTimeout(f,200));return [a,q()]});if(s)ok(s[0]!==s[1]&&/^0?\.3,1$/.test(s[1]),lv+' slides: the dots follow',s);
  // an unknown name, then Home
  await p.evaluate(()=>{const b=document.createElement('button');b.dataset.do='chart';b.dataset.dov='NVDA';b.id='zz';document.body.appendChild(b);b.click()});await p.waitForSelector('#wcFS',{timeout:9000}).catch(()=>{});ok(await p.evaluate(()=>!!document.getElementById('wcFS')&&document.documentElement.classList.contains('wcOn')),lv+' the big chart opens');
  await p.evaluate(()=>(document.getElementById('wcX')||document.body).click());await p.waitForTimeout(200);ok(await p.evaluate(()=>!document.getElementById('wcFS')&&!document.documentElement.classList.contains('wcOn')),lv+' and closes');
  await p.evaluate(()=>{const b=document.getElementById('zz');b.dataset.do='home';b.click()});await p.waitForTimeout(400);ok(await p.evaluate(()=>!!document.querySelector('#nav [data-pg=trade].on')),lv+' back to Home');
  await p.evaluate(()=>{const b=document.getElementById('zz');b.dataset.do='constructor';b.click();b.remove()});
  ok(!bad.length,lv+' nothing of WOLF is refused',bad);ok(!er.length,lv+' no page error',er);bad.length=0;
  // a stranger's code: inside a tag, as a new inline script, from another address, as text
  const r=await p.evaluate(async()=>{window.__evil=[];const d=document.createElement('div');d.innerHTML='<img src="data:," onerror="__evil.push(1)"><a href="javascript:__evil.push(2)" id="evA">x</a>';document.body.appendChild(d);const s=document.createElement('script');s.textContent='__evil.push(3)';document.body.appendChild(s);const o=document.createElement('script');o.src='https://evil.example/x.js';document.body.appendChild(o);document.getElementById('evA').click();try{setTimeout('__evil.push(4)',0)}catch(e){}await new Promise(r=>setTimeout(r,400));return __evil});
  ok(r.length===0&&bad.length>=4,lv+' a stranger\'s script does not run',[r,bad]);await c.close()}
await b.close();console.log(`csp: ${P} passed, ${X} failed`);process.exit(X?1:0)})();
