// Devices + accessibility (21 Dec 2026). Chromium (Android phone/tablet/desktop emulation, touch) AND WebKit (the Safari engine: iPhone, iPad, desktop).
// Automated only: this is an emulation, NOT a real iPhone/Android and NOT a real screen reader. Needs: npm i axe-core (NODE_PATH) and Playwright WebKit.
// Run: NODE_PATH=<folder with node_modules/axe-core> WOLF_TEST_DATA=<snapshot> node -r ./_offline.js device_a11y_test.js ../../index.html
const pw=require('playwright');const fs=require('fs');const axeSrc=fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');
(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};const info=[];
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const T0=Date.parse('2026-12-17T15:00:00Z');const J=o=>({contentType:'application/json',body:JSON.stringify(o)});
const SH=process.env.SHOTS;if(SH)fs.mkdirSync(SH,{recursive:true});
const profiles=[['chromium','Pixel 7'],['chromium','Galaxy Tab S4'],['webkit','iPhone 13'],['webkit','iPhone SE'],['webkit','iPad (gen 7)'],['chromium',null],['webkit',null]];
const AXE={};   // violations seen, keyed by rule, across profiles
for(const [eng,dn] of profiles){const name=eng+' '+(dn||'desktop');let b;try{b=await pw[eng].launch()}catch(e){console.log('NOT RUN',name,e.message.split('\n')[0]);continue}
 for(const dark of [true,false]){const tag=name+(dark?' dark':' light');
  const dev=dn?pw.devices[dn]:{viewport:{width:1320,height:900}};const ctx=await b.newContext(Object.assign({},dev,{serviceWorkers:'block',colorScheme:dark?'dark':'light'}));
  await ctx.clock.install({time:T0});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
  await p.route(/data\/px\.json/,r=>r.fulfill(J({at:new Date(T0-60e3).toISOString(),ses:'reg',px:{}})));
  await p.addInitScript(l=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_wtest','1');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_look',l)},dark?'dark':'light');
  await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2200);
  const touch=!!dev.hasTouch;const tap=async s=>touch?p.tap(s):p.click(s);
  const noOver=async w=>{const o=await p.evaluate(()=>[document.documentElement.scrollWidth>innerWidth+1]);ok(!o[0],tag+': no horizontal overflow '+w)};
  // an iPhone in the browser gets the Home Screen step first (scorecard row 39): a dialog that Escape does not close, and "Later" leads on to the welcome
  if(/iPhone|iPad/.test(dev.userAgent||'')){ok(/First, put WOLF on your Home Screen/.test(await p.locator('#sheet').innerText()),tag+': the Home Screen step comes first');await noOver('home screen step');await p.keyboard.press('Escape');ok(await p.locator('#sheet #wlLt').count()===1,tag+': the Home Screen step is not closed by Escape');await tap('#wlLt');await p.waitForTimeout(400);ok(await p.locator('#sheet #wlBeg').count()===1,tag+': "Later" leads to the welcome')}
  // welcome dialog
  ok(await p.locator('#sheet [role=dialog]').count()===1,tag+': welcome is a dialog');ok(!!(await p.getAttribute('#sheet [role=dialog]','aria-labelledby')),tag+': dialog has a name');
  await noOver('welcome');
  // keyboard: Tab stays inside the dialog (desktop engines)
  if(!touch){const ins=[];for(let i=0;i<8;i++){await p.keyboard.press('Tab');ins.push(await p.evaluate(()=>!!document.activeElement.closest('#sheet')))}ok(ins.every(Boolean),tag+': Tab stays inside the dialog '+ins.join())}
  // Escape does not close the first-run welcome
  await p.keyboard.press('Escape');ok(await p.locator('#sheet #wlBeg').count()===1,tag+': first-run welcome is not closed by Escape');
  // axe on the welcome
  const axe=async(label,ctxSel)=>{await p.addScriptTag({content:axeSrc}).catch(()=>{});const r=await p.evaluate(async sel=>{const res=await axe.run(sel?document.querySelector(sel):document,{runOnly:['wcag2a','wcag2aa','wcag21aa','best-practice'],resultTypes:['violations']});return res.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,help:v.help,ex:v.nodes[0]&&v.nodes[0].target.join(' ').slice(0,80)}))},ctxSel||null);
    for(const v of r){const k=v.id;(AXE[k]=AXE[k]||{impact:v.impact,help:v.help,where:new Set(),ex:v.ex,n:0}).where.add(label+' @'+tag);AXE[k].n+=v.n}return r};
  await axe('welcome','#sheet');
  await tap('#wlN');await p.waitForTimeout(200);await tap('#wlBeg');await p.waitForTimeout(600);ok(await p.locator('#wlBeg').count()===0,tag+': tap Beginner closes welcome');
  ok(/Tell me when to buy and sell/.test(await p.locator('#sheet').innerText()),tag+': the alert step follows the welcome');await axe('alert step','#sheet');await p.keyboard.press('Escape');await p.waitForTimeout(400);ok(await p.locator('#sheet').count()===0,tag+': the alert step closes');
  ok(await p.evaluate(()=>localStorage.getItem('wt_lvl'))==='beg',tag+': level saved by touch/click');await noOver('home');
  await axe('home');
  if(SH)await p.screenshot({path:SH+'/dev-'+tag.replace(/[^a-z0-9]+/gi,'-')+'-home.png'});
  // tap targets on home + settings (WCAG 2.5.8 minimum 24px; 44px recommended)
  const tt=async w=>{const r=await p.evaluate(()=>{const els=[...document.querySelectorAll('button,a[href],summary,input,select,[role=tab]')].filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&e.offsetParent!==null});let lt24=[],lt44=0;els.forEach(e=>{const r=e.getBoundingClientRect();if(Math.min(r.width,r.height)<24)lt24.push((e.id||e.className||e.tagName)+':'+Math.round(r.width)+'x'+Math.round(r.height));else if(Math.min(r.width,r.height)<44)lt44++});return {n:els.length,lt24:lt24.slice(0,5),nlt24:lt24.length,lt44}});
    ok(r.nlt24===0,tag+': '+w+' tap targets all >=24px (WCAG 2.5.8) '+(r.nlt24?JSON.stringify(r.lt24):''));info.push(tag+' '+w+': '+r.n+' targets, '+r.lt44+' between 24 and 44px')};
  await tt('home');
  await p.evaluate(()=>setSheet());await p.waitForTimeout(300);await tt('settings');await axe('settings','#sheet');
  // keyboard: Escape closes a normal sheet and focus returns
  if(!touch){await p.keyboard.press('Escape');await p.waitForTimeout(100);ok(await p.locator('#sheet').count()===0,tag+': Escape closes Settings')}else await p.evaluate(()=>document.getElementById('sheet').remove());
  for(const [lab,fn] of [['account',"wtAcct.account()"],['privacy',"wtAcct.privacy()"],['help',"wtAcct.help()"]]){await p.evaluate(fn);await p.waitForTimeout(350);await axe(lab,'#sheet');await p.evaluate(()=>{const s=document.getElementById('sheet');if(s)s.remove()})}
  await p.evaluate(()=>wtAcct.account());await p.waitForTimeout(300);await p.click('[data-t=signup]');await p.waitForTimeout(200);
  ok(await p.evaluate(()=>[...document.querySelectorAll('#sheet input')].every(i=>i.labels&&i.labels.length>0&&i.autocomplete)),tag+': every sign-up field has a label and autocomplete');
  if(SH)await p.screenshot({path:SH+'/dev-'+tag.replace(/[^a-z0-9]+/gi,'-')+'-signup.png'});
  // a stock page (chart, forecasts) renders on this engine without errors
  await p.evaluate(()=>{const s=document.getElementById('sheet');if(s)s.remove()});
  const sym=await p.evaluate(()=>{try{return Object.keys(__wt.D.items).find(t=>__wt.D.items[t])}catch(e){return null}});
  if(sym){await p.evaluate(t=>open(t),sym);await p.waitForTimeout(1200);ok(await p.locator('svg').count()>0,tag+': stock page '+sym+' draws charts');await axe('stock page');await noOver('stock page');if(SH&&dark)await p.screenshot({path:SH+'/dev-'+tag.replace(/[^a-z0-9]+/gi,'-')+'-stock.png'})}
  ok(errs.length===0,tag+': no page errors '+errs.join('|'));await ctx.close()}
 await b.close()}
const rank={critical:0,serious:1,moderate:2,minor:3};
console.log('--- axe findings (unique rules over all pages and engines) ---');
Object.entries(AXE).sort((a,c)=>rank[a[1].impact]-rank[c[1].impact]).forEach(([k,v])=>console.log(v.impact.padEnd(9),k,'x'+v.n,'|',v.help,'| e.g.',v.ex,'| on',[...v.where].slice(0,3).join('; ')));
const bad=Object.values(AXE).filter(v=>v.impact==='critical'||v.impact==='serious');ok(bad.length===0,'axe: no critical/serious violations ('+bad.length+')');
console.log(info.slice(0,8).join('\n'));
console.log(`device+a11y: ${P} passed, ${F} failed`);process.exit(F?1:0)})();
