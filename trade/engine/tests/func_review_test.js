// Code review, 25 Dec 2026 (build 1798126000): function bugs that were reproduced in a browser. Each check failed on that build.
const {chromium}=require('playwright');const fs=require('fs');let P=0,F=0;const ok=(c,m)=>{c?P++:(F++,console.log('FAIL',m))};
const TD=process.env.WOLF_TEST_DATA+'/trade/data/';
(async()=>{const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8').replace('window.__wt={','window.__ev=s=>eval(s);window.__wt={'),b=await chromium.launch(),errs=[];
const mk=async(lv,hash,pre)=>{const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',hasTouch:true}),p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));if(pre)await pre(p);
 await p.addInitScript(l=>{localStorage.setItem('wt_lvl',l);localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1');localStorage.setItem('wt_fav','["NVDA","BTC"]')},lv);
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/'+(hash||''),{waitUntil:'domcontentloaded'});return {c,p}};
// 7. Watchlist "Add": the editor shows its search box, names and Done on every level
for(const lv of ['beg','adv','pro']){const {c,p}=await mk(lv);await p.waitForTimeout(2500);await p.evaluate(()=>window.__ev("go('watch')"));await p.waitForTimeout(700);
 const has=await p.locator('#wled').count();if(has){await p.locator('#wled').first().click();await p.waitForTimeout(700)}
 const r=await p.evaluate(()=>{const v=document.getElementById('view'),vis=e=>!!e&&e.getBoundingClientRect().height>0&&getComputedStyle(e).display!=='none';return {inp:[...v.querySelectorAll('input')].filter(vis).length,hid:[...v.querySelectorAll('.fdH')].length,btn:[...v.querySelectorAll('button')].filter(vis).map(e=>e.textContent.trim()).filter(x=>/Done/.test(x)).join('|').slice(0,60)}});
 ok(has>0&&r.inp>=1&&r.hid===0&&/Done/.test(r.btn),lv+': Watchlist Add shows the editor (inputs '+r.inp+', hidden parts '+r.hid+', buttons '+r.btn+')');
 // a title that carries an info sign opens and closes with a tap
 const t=await p.evaluate(()=>{window.__ev("go('news')");return 1});await p.waitForTimeout(900);
 const d=await p.evaluate(()=>{const h=[...document.querySelectorAll('#view [data-fd]')].find(e=>e.getBoundingClientRect().height>0);if(!h)return null;const a=h.getAttribute('aria-expanded');h.click();const b2=h.getAttribute('aria-expanded');h.click();return [a,b2,h.getAttribute('aria-expanded')]});
 ok(!d||(d[0]!==d[1]&&d[0]===d[2]),lv+': a section title on News opens and closes with a tap '+JSON.stringify(d));await c.close()}
// 1. a newer elc.json must not take away the charts of the open page
{let newer=false;const {c,p}=await mk('pro','#NVDA',async p=>{await p.route(/data\/elc\.json/,async r=>{const j=JSON.parse(fs.readFileSync(TD+'elc.json','utf8'));if(newer)j.at=new Date(Date.parse(j.at)+60e3).toISOString().replace('.000Z','Z');r.fulfill({body:JSON.stringify(j),contentType:'application/json'})})});
 await p.waitForTimeout(4000);const a=await p.evaluate(()=>{const it=window.__wt.D.items.NVDA;return {ch:it.ch,vh:Object.values(it.tf).filter(x=>x&&x.vh).length,at:window.__wt.D.at}});
 newer=true;await p.evaluate(()=>window.wtRetry());await p.waitForTimeout(1500);
 const z=await p.evaluate(()=>{const it=window.__wt.D.items.NVDA;return {ch:it.ch,vh:Object.values(it.tf).filter(x=>x&&x.vh).length,at:window.__wt.D.at}});
 ok(a.vh>0&&z.at!==a.at&&z.ch&&z.vh===a.vh,'after a newer data file the open stock keeps its chart data '+JSON.stringify([a,z]));
 await p.evaluate(()=>window.__ev("detail('NVDA')"));await p.waitForTimeout(1200);const tx=await p.evaluate(()=>{document.querySelectorAll('#view details').forEach(d=>d.open=true);return {load:/Loading…/.test(document.getElementById('view').innerText),svg:document.querySelectorAll('#view svg[data-cx]').length}});
 ok(!tx.load&&tx.svg>=3,'and the page still draws its charts after a redraw '+JSON.stringify(tx));
 // 6 + 2. Back from a stock page stays in WOLF; an address with a symbol opens that symbol
 await p.evaluate(()=>window.__ev("go('trade')"));await p.waitForTimeout(600);const len0=await p.evaluate(()=>history.length);
 await p.evaluate(()=>window.__ev("open('AMD')"));await p.waitForTimeout(1200);const o1=await p.evaluate(()=>({cur:window.__ev('cur'),hash:location.hash,len:history.length}));
 ok(o1.cur==='AMD'&&o1.hash==='#AMD'&&o1.len===len0+1,'opening a stock adds one step to the history '+JSON.stringify(o1)+' from '+len0);
 await p.goBack().catch(()=>{});await p.waitForTimeout(900);const o2=await p.evaluate(()=>({cur:window.__ev('cur'),href:location.href,bk:!!document.getElementById('bk')}));
 ok(o2.cur===null&&/\/wolf\/trade\//.test(o2.href)&&!o2.bk,'Back from a stock page returns to the page before, inside WOLF '+JSON.stringify(o2));
 await p.evaluate(()=>window.__ev("open('AMD')"));await p.waitForTimeout(900);await p.locator('#bk').click();await p.waitForTimeout(700);const o3=await p.evaluate(()=>({cur:window.__ev('cur'),hash:location.hash}));
 ok(o3.cur===null&&o3.hash==='','the page\'s own back arrow still returns to the list '+JSON.stringify(o3));
 await p.evaluate(()=>{location.hash='#GD'});await p.waitForTimeout(1500);const o4=await p.evaluate(()=>({cur:window.__ev('cur'),bk:!!document.getElementById('bk')}));
 ok(o4.cur==='GD'&&o4.bk,'an address that names a symbol opens its page (Open GD in the inbox) '+JSON.stringify(o4));
 // 4. a new version never reloads the page while she types
 await p.evaluate(()=>window.__ev("go('trade')"));await p.waitForTimeout(500);let nav=0;p.on('framenavigated',f=>{if(f===p.mainFrame())nav++});
 await p.route(/version\.json/,r=>r.fulfill({body:'{"v":"9999999999"}',contentType:'application/json'}));
 await p.evaluate(()=>{const i=document.getElementById('q');i.focus();i.value='NV';return window.__ev('chkVer()')});await p.waitForTimeout(1200);
 ok(nav===0&&await p.evaluate(()=>document.getElementById('q').value)==='NV','a new version does not reload the page while a text field has the focus (reloads '+nav+')');await c.close()}
// 5. slow server: the buttons work before the data arrives, and a symbol link opens when it does
{const {c,p}=await mk('beg','#NVDA',async p=>{await p.route(/data\/elc\.json/,async r=>{await new Promise(z=>setTimeout(z,7000));r.fulfill({body:fs.readFileSync(TD+'elc.json','utf8'),contentType:'application/json'})})});
 await p.waitForTimeout(4000);const e=await p.evaluate(()=>({bell:typeof document.getElementById('bell').onclick,inbox:typeof document.getElementById('inbox').onclick,items:Object.keys(window.__wt.D.items||{}).length}));
 ok(e.items===0&&e.bell==='function','with the data 7 s late, the bell works after 4 s '+JSON.stringify(e));
 await p.waitForTimeout(6500);const g=await p.evaluate(()=>({items:Object.keys(window.__wt.D.items||{}).length,cur:window.__ev('cur'),none:!!document.getElementById('symNone'),bk:!!document.getElementById('bk')}));
 ok(g.items>50&&g.cur==='NVDA'&&!g.none&&g.bk,'and the symbol of the link opens when the data arrives '+JSON.stringify(g));await c.close()}
// T1, T2 (readers): a paused rule and an index give a page no state; 8: date formatters are built once; 12: damaged saved data never blanks Home; 9: price-line alerts are in the backup
{const {c,p}=await mk('adv','',async p=>{await p.addInitScript(()=>{if(sessionStorage.getItem('z'))return;sessionStorage.setItem('z','1');localStorage.setItem('wt_done','{}');localStorage.setItem('wt_pos','{"NVDA|4h|x":null}')})});
 await p.addInitScript(()=>{localStorage.setItem('wt_fav','{"a":1}')});await p.reload({waitUntil:'domcontentloaded'});await p.waitForTimeout(3500);
 const h=await p.evaluate(()=>({len:(document.getElementById('view').innerText||'').length,fav:Array.isArray(window.__wt.FAV)}));ok(h.len>200&&h.fav,'Home is drawn with damaged saved values '+JSON.stringify(h));
 const st=await p.evaluate(()=>{const f=t=>{const it=window.__wt.D.items[t];return it?window.__ev('actU("'+t+'",D.items["'+t+'"]).a'):'none'};const raw=t=>Object.entries((window.__wt.D.items[t]||{}).sig||{}).filter(([k,v])=>v.state==='sell').map(x=>x[0]).join();return {irdm:f('IRDM'),irdmRaw:raw('IRDM'),vix:f('VIX'),tag:window.__ev('clm("30mb").tag')}});
 ok(st.irdm==='wait'&&/30m/.test(st.irdmRaw)&&st.tag==='paused'&&st.vix==='wait','paused Scalp gives IRDM no SELL state, VIX has no state '+JSON.stringify(st));
 const own=await p.evaluate(()=>{window.__ev('POS["IRDM|30mb|2026-12-10 10:00"]={t:"IRDM",px:45,ts:1}');const a=window.__ev('act(D.items.IRDM).a');window.__ev('delete POS["IRDM|30mb|2026-12-10 10:00"]');return a});
 ok(own==='sell','a reader who holds a trade of the paused rule still sees its SELL ('+own+')');
 const n=await p.evaluate(()=>{const O=Intl.DateTimeFormat;let k=0;Intl.DateTimeFormat=function(...a){k++;return new O(...a)};Intl.DateTimeFormat.prototype=O.prototype;for(let i=0;i<300;i++){window.__ev('nyParts(new Date('+(1798000000000+i*6e4)+'))');window.__ev('nyMs("2026-12-17 10:30")')}Intl.DateTimeFormat=O;return k});
 ok(n<=2,'600 New York time calls build at most 2 date formatters (before: one each) '+n);
 const bk=await p.evaluate(()=>window.__ev('BK.includes("wt_lines")'));ok(bk&&/'wt_ho','wt_lines'\]/.test(fs.readFileSync(require('path').join(__dirname,'..','..','account.js'),'utf8')),'own price-line alerts are in both backup lists');
 const sw=fs.readFileSync(require('path').join(__dirname,'..','..','sw.js'),'utf8');ok(/mode === 'navigate'/.test(sw)&&/caches\.match\('\.\/'\)/.test(sw),'offline, a tapped alert opens the app from the cache');
 // D1, D10: rows of data are never folded into an info sign
 const fo=await p.evaluate(()=>{const v=document.getElementById('view');const d=document.createElement('div');d.className='sum';d.innerHTML='<b>T</b><div class="mdLi">'+'word '.repeat(30)+'</div><div class="jr">'+'word '.repeat(30)+'</div><p>'+'word '.repeat(30)+'</p>';v.appendChild(d);window.__ev('tidyNotes(document.getElementById("view"))');const r={li:!!d.querySelector('details .mdLi'),jr:!!d.querySelector('details .jr'),p:!!d.querySelector('details p')};d.remove();return r});
 ok(!fo.li&&!fo.jr&&fo.p,'long rows of Models and Journal stay open, a long note still folds '+JSON.stringify(fo));await c.close()}
// 13: a missing m4.json is not "0 open trades"; 3: Restore from the account also restores "no currency chosen"
{const {c,p}=await mk('pro','',async p=>{await p.route(/data\/m4\.json/,r=>r.fulfill({status:404,body:'no'}))});await p.waitForTimeout(3000);await p.evaluate(()=>window.__ev("go('sig')"));await p.waitForTimeout(900);
 const t=await p.evaluate(()=>{document.querySelectorAll('#view .fdH').forEach(e=>e.classList.remove('fdH'));document.querySelectorAll('#view details').forEach(d=>d.open=true);return (document.getElementById('view').innerText||'').replace(/\s+/g,' ')});
 ok(/has not arrived yet/.test(t)&&!/running now \(0\)/.test(t)&&!/No open trade\./.test(t),'without m4.json Signals says the list has not arrived, not "(0) · No open trade" | '+(t.match(/running now.{0,120}/)||[''])[0]);
 ok(!/code review|\/\/ /.test(t.slice(0,3000)),'no code comment is printed on the page');
 ok(!/k!=='wt_lvl'&&k!=='wt_cur'/.test(fs.readFileSync(require('path').join(__dirname,'..','..','account.js'),'utf8')),'account Restore clears the currency when the copy has none');await c.close()}
// D6: price tags at the right edge of the candle chart never lie on each other
{const {c,p}=await mk('pro','#NVDA');await p.waitForTimeout(3500);let n=0,bad=[];
 for(const t of ['NVDA','TSLA','BTC','AMD']){await p.evaluate(t=>window.__ev("open('"+t+"')"),t);await p.waitForTimeout(1800);await p.evaluate(t=>window.__ev("wolfChart('"+t+"')"),t);await p.waitForTimeout(1500);
  const r=await p.evaluate(()=>{let n=0,m=99;document.querySelectorAll('svg[data-wcsvg]').forEach(g=>{const R=[...g.querySelectorAll('rect[data-ptag]')].map(e=>+e.getAttribute('y')+(e.getAttribute('fill')==='var(--line)'?.5:0)).sort((a,b)=>a-b);n+=R.length;for(let i=1;i<R.length;i++)m=Math.min(m,R[i]-R[i-1])});return {n,m}});
  n+=r.n;if(r.n>1&&r.m<12.9)bad.push(t+' '+r.m.toFixed(1));await p.evaluate(()=>{const f=document.getElementById('wcFS');if(f)f.remove()})}
 ok(n>=6&&!bad.length,'candle chart: '+n+' price tags on 4 names, none closer than one tag height | '+bad.join(', '));await c.close()}
// 14: closed rows keep their answer line after a title is tapped; T3: "could not look" is said, with Try again and a visible Home button
{const {c,p}=await mk('beg','',async p=>{await p.addInitScript(()=>{try{Object.defineProperty(window,'mlAll',{get:()=>false,set(){},configurable:true})}catch(e){}})});await p.waitForTimeout(3000);await p.evaluate(()=>{window.__ev("COSYM='NVDA';go('company')")});await p.waitForTimeout(3000);
 const cnt=()=>p.evaluate(()=>[...document.querySelectorAll('#view .mlH')].filter(e=>e.getBoundingClientRect().height>0&&!e.classList.contains('fdH')).length);
 const a0=await cnt();await p.evaluate(()=>{const h=[...document.querySelectorAll('#view [data-fd]')].filter(e=>e.getBoundingClientRect().height>0).pop();if(h){h.click();h.click()}});await p.waitForTimeout(600);const a1=await cnt();
 ok(a0>=1&&a1===a0,'Company: the '+a0+' answer lines of closed rows are still there after a title is opened and closed ('+a1+')');
 await p.evaluate(()=>window.__ev("open('GOOG')"));await p.waitForTimeout(3500);
 const g=await p.evaluate(()=>{const b=document.getElementById('bkN'),r=document.getElementById('rtN'),v=e=>!!e&&e.getBoundingClientRect().height>0;return {tx:(document.getElementById('view').innerText||'').replace(/\s+/g,' ').slice(0,200),bk:v(b),rt:v(r),fd:document.querySelectorAll('#symNone .fdH').length}});
 ok(/could not look for/.test(g.tx)&&!/did not find/.test(g.tx)&&g.bk&&g.rt&&g.fd===0,'a name outside the main list while the wider list does not answer: "could not look", Try again and Home visible '+JSON.stringify(g));
 await p.evaluate(()=>window.__ev("symNone('ZZZQX')"));const z=await p.evaluate(()=>({bk:document.getElementById('bkN').getBoundingClientRect().height>0,fd:document.querySelectorAll('#symNone .fdH').length}));ok(z.bk&&z.fd===0,'the message page never folds its text and button '+JSON.stringify(z));await c.close()}
ok(errs.length===0,'no page errors '+errs.slice(0,3).join(' | '));
console.log(`function review: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})().catch(e=>{console.log(e.message);console.log('test crashed: 0 passed, 1 failed');process.exit(1)});
